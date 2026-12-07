-- End-to-end encrypted envelopes are longer than the text they hide (base64 plus two public keys).
-- Plain text stays capped at 4000 characters by the application; this allows the larger ciphertext.
ALTER TABLE "Message" DROP CONSTRAINT "Message_body_length_check";
ALTER TABLE "Message" ADD CONSTRAINT "Message_body_length_check" CHECK (
  "body" IS NULL
  OR char_length("body") <= 4000
  OR ("body" LIKE 'e2ee1.%' AND char_length("body") <= 24000)
);
