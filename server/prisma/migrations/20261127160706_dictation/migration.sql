-- CreateTable
CREATE TABLE `st_dictation_sessions` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `child_id` CHAR(36) NOT NULL,
    `subject` VARCHAR(8) NOT NULL,
    `textbook_id` CHAR(36) NOT NULL,
    `lesson_ids` JSON NOT NULL,
    `mode` VARCHAR(10) NOT NULL,
    `input_mode` VARCHAR(10) NOT NULL,
    `total` INTEGER NOT NULL,
    `correct` INTEGER NOT NULL,
    `wrong` INTEGER NOT NULL,
    `hinted` INTEGER NOT NULL,
    `items` JSON NOT NULL,
    `finished_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `st_dictation_sessions_family_id_child_id_finished_at_idx`(`family_id`, `child_id`, `finished_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_wrong_words` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `child_id` CHAR(36) NOT NULL,
    `word_id` CHAR(36) NOT NULL,
    `subject` VARCHAR(8) NOT NULL,
    `text` VARCHAR(200) NOT NULL,
    `wrong_count` INTEGER NOT NULL DEFAULT 0,
    `correct_streak` INTEGER NOT NULL DEFAULT 0,
    `last_wrong_at` DATETIME(3) NOT NULL,
    `next_review_at` DATETIME(3) NOT NULL,
    `mastered` BOOLEAN NOT NULL DEFAULT false,

    INDEX `st_wrong_words_family_id_child_id_mastered_idx`(`family_id`, `child_id`, `mastered`),
    UNIQUE INDEX `st_wrong_words_child_id_word_id_key`(`child_id`, `word_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
