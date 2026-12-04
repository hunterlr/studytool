-- CreateTable
CREATE TABLE `st_checkins` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `child_id` CHAR(36) NOT NULL,
    `date` CHAR(10) NOT NULL,
    `dictation` INTEGER NOT NULL DEFAULT 0,
    `recite` INTEGER NOT NULL DEFAULT 0,
    `mistake_redo` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `st_checkins_family_id_child_id_date_key`(`family_id`, `child_id`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
