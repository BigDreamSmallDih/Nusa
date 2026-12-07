import type { Channel, ChannelFollow, ChannelPost } from '@prisma/client';
import { Prisma } from '@prisma/client';
import {
  CHANNEL_DESCRIPTION_MAX,
  OFFICIAL_CHANNEL_HANDLE,
  SocketEvents,
  type ChannelDTO,
  type ChannelPostDTO,
} from '@nusa/shared';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { notifyChannelPost } from '../notifications/notification.service';
import { hub } from '../sockets/hub';

const OFFICIAL_ID = 'official-nusa-channel';

type ChannelRow = Channel & { _count: { follows: number } };

const channelInclude = { _count: { select: { follows: true } } } as const;

export function toPostDTO(p: ChannelPost): ChannelPostDTO {
  return { id: p.id, channelId: p.channelId, body: p.body, createdAt: p.createdAt.toISOString() };
}

async function viewerCanPost(userId: string, channel: Channel): Promise<boolean> {
  if (channel.ownerId === userId) return true;
  if (!channel.official) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { verified: true } });
  return user?.verified === true;
}

async function toChannelDTO(userId: string, channel: ChannelRow, follow: ChannelFollow | null): Promise<ChannelDTO> {
  const [lastPost, unreadCount, canPost] = await Promise.all([
    prisma.channelPost.findFirst({ where: { channelId: channel.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
    follow ? prisma.channelPost.count({ where: { channelId: channel.id, createdAt: { gt: follow.lastReadAt } } }) : Promise.resolve(0),
    viewerCanPost(userId, channel),
  ]);
  return {
    id: channel.id,
    handle: channel.handle,
    name: channel.name,
    description: channel.description,
    verified: channel.verified,
    official: channel.official,
    followerCount: channel._count.follows,
    following: follow !== null,
    canPost,
    unreadCount,
    lastPost: lastPost ? toPostDTO(lastPost) : null,
  };
}

/** Creates the official NUSA channel if it does not exist yet. Safe to call on every start. */
export async function ensureOfficialChannel(): Promise<Channel> {
  return prisma.channel.upsert({
    where: { handle: OFFICIAL_CHANNEL_HANDLE },
    create: {
      id: OFFICIAL_ID,
      handle: OFFICIAL_CHANNEL_HANDLE,
      name: 'Nusa',
      description: 'Official news and updates from the NUSA team.',
      verified: true,
      official: true,
    },
    update: { verified: true, official: true },
  });
}

/** Every new account follows the official channel by default. */
export async function subscribeToOfficialChannel(userId: string): Promise<void> {
  const channel = await prisma.channel.findUnique({ where: { handle: OFFICIAL_CHANNEL_HANDLE }, select: { id: true } });
  if (!channel) return;
  await prisma.channelFollow.upsert({
    where: { channelId_userId: { channelId: channel.id, userId } },
    create: { channelId: channel.id, userId },
    update: {},
  });
}

export async function listFollowed(userId: string): Promise<ChannelDTO[]> {
  const follows = await prisma.channelFollow.findMany({
    where: { userId },
    include: { channel: { include: channelInclude } },
  });
  const dtos = await Promise.all(follows.map((f) => toChannelDTO(userId, f.channel, f)));
  // Most recently active first; channels with no posts yet fall back to when you followed them.
  const stamp = (d: ChannelDTO, f: ChannelFollow | undefined) => (d.lastPost ? Date.parse(d.lastPost.createdAt) : (f?.createdAt.getTime() ?? 0));
  const byId = new Map(follows.map((f) => [f.channelId, f]));
  return dtos.sort((a, b) => stamp(b, byId.get(b.id)) - stamp(a, byId.get(a.id)));
}

export async function discoverChannels(userId: string): Promise<ChannelDTO[]> {
  const channels = await prisma.channel.findMany({
    where: { follows: { none: { userId } } },
    include: channelInclude,
    orderBy: { createdAt: 'asc' },
    take: 30,
  });
  return Promise.all(channels.map((c) => toChannelDTO(userId, c, null)));
}

async function requireChannel(id: string): Promise<ChannelRow> {
  const channel = await prisma.channel.findUnique({ where: { id }, include: channelInclude });
  if (!channel) throw notFound('Channel not found');
  return channel;
}

export async function getChannel(userId: string, id: string): Promise<ChannelDTO> {
  const channel = await requireChannel(id);
  const follow = await prisma.channelFollow.findUnique({ where: { channelId_userId: { channelId: id, userId } } });
  return toChannelDTO(userId, channel, follow);
}

export async function followChannel(userId: string, id: string): Promise<ChannelDTO> {
  await requireChannel(id);
  await prisma.channelFollow.upsert({
    where: { channelId_userId: { channelId: id, userId } },
    create: { channelId: id, userId },
    update: {},
  });
  return getChannel(userId, id);
}

export async function unfollowChannel(userId: string, id: string): Promise<ChannelDTO> {
  await requireChannel(id);
  await prisma.channelFollow.deleteMany({ where: { channelId: id, userId } });
  return getChannel(userId, id);
}

export async function listPosts(id: string, before: string | undefined, limit: number): Promise<ChannelPostDTO[]> {
  await requireChannel(id);
  const cursor = before ? new Date(before) : null;
  if (cursor && Number.isNaN(cursor.getTime())) throw badRequest('Invalid "before" value');
  const posts = await prisma.channelPost.findMany({
    where: { channelId: id, ...(cursor ? { createdAt: { lt: cursor } } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });
  return posts.map(toPostDTO);
}

export async function markChannelRead(userId: string, id: string): Promise<void> {
  await prisma.channelFollow.updateMany({ where: { channelId: id, userId }, data: { lastReadAt: new Date() } });
}

export async function createPost(userId: string, id: string, body: string): Promise<ChannelPostDTO> {
  const channel = await requireChannel(id);
  if (!(await viewerCanPost(userId, channel))) throw forbidden('Only the channel team can post here');
  const post = await prisma.channelPost.create({ data: { channelId: id, authorId: userId, body } });
  const dto = toPostDTO(post);
  const followers = await prisma.channelFollow.findMany({ where: { channelId: id }, select: { userId: true } });
  const followerIds = followers.map((f) => f.userId);
  hub.emitToUsers(followerIds, SocketEvents.ChannelPost, { channelId: id, post: dto });
  void notifyChannelPost({
    recipientIds: followerIds.filter((f) => f !== userId),
    channelId: id,
    channelName: channel.name,
    body,
  }).catch(() => undefined);
  // The author has obviously read their own post.
  await markChannelRead(userId, id);
  return dto;
}

export interface CreateChannelInput {
  handle: string;
  name: string;
  description: string;
}

/** For now only verified accounts can start channels; everyone can follow them. */
export async function createChannel(userId: string, input: CreateChannelInput): Promise<ChannelDTO> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { verified: true } });
  if (!user?.verified) throw forbidden('Only verified accounts can create channels for now');
  if (input.description.length > CHANNEL_DESCRIPTION_MAX) throw badRequest('Description is too long');
  try {
    const channel = await prisma.channel.create({
      data: {
        handle: input.handle,
        name: input.name,
        description: input.description,
        verified: true,
        ownerId: userId,
        follows: { create: { userId } },
      },
      include: channelInclude,
    });
    const follow = await prisma.channelFollow.findUnique({ where: { channelId_userId: { channelId: channel.id, userId } } });
    return toChannelDTO(userId, channel, follow);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw conflict('That channel handle is taken');
    throw err;
  }
}
