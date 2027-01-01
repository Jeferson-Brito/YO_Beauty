CREATE TABLE "AccountCart" (
  "userId" TEXT NOT NULL,
  "lines" JSONB NOT NULL,
  "appliedIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  CONSTRAINT "AccountCart_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "AccountCart_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "ReviewHelpfulVote" (
  "reviewId" TEXT NOT NULL,
  "voterKey" TEXT NOT NULL,
  CONSTRAINT "ReviewHelpfulVote_pkey" PRIMARY KEY ("reviewId", "voterKey"),
  CONSTRAINT "ReviewHelpfulVote_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "ProductReview"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
