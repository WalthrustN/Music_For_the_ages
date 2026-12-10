-- AlterTable
ALTER TABLE "genres" ADD COLUMN "summary" TEXT,
ADD COLUMN "guide_only" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "group_label" TEXT,
ADD COLUMN "origin_year" INTEGER;

-- CreateTable
CREATE TABLE "genre_aliases" (
    "id" SERIAL NOT NULL,
    "genre_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "genre_aliases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "genre_links" (
    "from_id" INTEGER NOT NULL,
    "to_id" INTEGER NOT NULL,

    CONSTRAINT "genre_links_pkey" PRIMARY KEY ("from_id","to_id")
);

-- CreateTable
CREATE TABLE "genre_eras" (
    "id" SERIAL NOT NULL,
    "genre_id" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "years" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "open_genre_slug" TEXT,
    "open_year" INTEGER,

    CONSTRAINT "genre_eras_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "genre_aliases_genre_id_name_key" ON "genre_aliases"("genre_id", "name");

-- CreateIndex
CREATE INDEX "genre_links_to_id_idx" ON "genre_links"("to_id");

-- CreateIndex
CREATE INDEX "genre_eras_genre_id_sort_order_idx" ON "genre_eras"("genre_id", "sort_order");

-- AddForeignKey
ALTER TABLE "genre_aliases" ADD CONSTRAINT "genre_aliases_genre_id_fkey" FOREIGN KEY ("genre_id") REFERENCES "genres"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genre_links" ADD CONSTRAINT "genre_links_from_id_fkey" FOREIGN KEY ("from_id") REFERENCES "genres"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genre_links" ADD CONSTRAINT "genre_links_to_id_fkey" FOREIGN KEY ("to_id") REFERENCES "genres"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genre_eras" ADD CONSTRAINT "genre_eras_genre_id_fkey" FOREIGN KEY ("genre_id") REFERENCES "genres"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- chart_reader stays SELECT-only on tables added after the original grant.
GRANT SELECT ON "genre_aliases", "genre_links", "genre_eras" TO chart_reader;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON "genre_aliases", "genre_links", "genre_eras" FROM chart_reader;
