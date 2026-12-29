-- Theatre type (multiplex or single screen) and optional screen count.
CREATE TYPE "TheatreType" AS ENUM ('MULTIPLEX', 'SINGLE_SCREEN', 'UNKNOWN');

ALTER TABLE "Theatre" ADD COLUMN "theatreType" "TheatreType" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN "screenCount" INTEGER;

-- Pre-fill only the clear-cut cases; everything else stays UNKNOWN for admin review.
UPDATE "Theatre" SET "theatreType" = 'MULTIPLEX'
WHERE "name" ~* '(multiplex|cineplex|megaplex|superplex|\mpvr\M|\minox\M|cin[eé]polis|cinephile|\mmiraj\M|gopalan|movie ?time|bharath? cinemas|mukta a2|smart moviz|\mamb cinemas)';

UPDATE "Theatre" SET "theatreType" = 'SINGLE_SCREEN', "screenCount" = 1
WHERE "theatreType" = 'UNKNOWN'
  AND "name" ~* '(talkies|talki|takies|chith?ra ?mandir|picture palace|picture house|\mtent\M|ಚಿತ್ರ ?ಮಂದಿರ|ಟಾಕೀಸ್)';
