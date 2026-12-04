-- CreateTable
CREATE TABLE `st_review_items` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `child_id` CHAR(36) NOT NULL,
    `item_type` VARCHAR(10) NOT NULL,
    `ref_id` CHAR(36) NOT NULL,
    `step` INTEGER NOT NULL DEFAULT 0,
    `due_at` DATETIME(3) NOT NULL,
    `mastered` BOOLEAN NOT NULL DEFAULT false,
    `last_result` VARCHAR(10) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `st_review_items_family_id_child_id_mastered_due_at_idx`(`family_id`, `child_id`, `mastered`, `due_at`),
    UNIQUE INDEX `st_review_items_child_id_item_type_ref_id_key`(`child_id`, `item_type`, `ref_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_poems` (
    `id` CHAR(36) NOT NULL,
    `title` VARCHAR(60) NOT NULL,
    `author` VARCHAR(30) NULL,
    `grade` INTEGER NOT NULL,
    `term` VARCHAR(2) NOT NULL,
    `textbook_id` CHAR(36) NULL,
    `lines` JSON NOT NULL,
    `keywords` JSON NOT NULL,

    INDEX `st_poems_grade_term_idx`(`grade`, `term`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
