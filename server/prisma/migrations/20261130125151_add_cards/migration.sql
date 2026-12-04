-- CreateTable
CREATE TABLE `st_cards` (
    `id` CHAR(36) NOT NULL,
    `subject` VARCHAR(8) NOT NULL,
    `grade` INTEGER NOT NULL,
    `term` VARCHAR(2) NOT NULL,
    `unit` VARCHAR(30) NOT NULL,
    `category` VARCHAR(10) NOT NULL,
    `title` VARCHAR(60) NOT NULL,
    `summary` VARCHAR(200) NOT NULL,
    `body` JSON NOT NULL,
    `keywords` JSON NOT NULL,
    `order` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `st_cards_subject_grade_term_unit_idx`(`subject`, `grade`, `term`, `unit`),
    UNIQUE INDEX `st_cards_subject_grade_term_title_key`(`subject`, `grade`, `term`, `title`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_card_favorites` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `child_id` CHAR(36) NOT NULL,
    `card_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `st_card_favorites_family_id_child_id_idx`(`family_id`, `child_id`),
    UNIQUE INDEX `st_card_favorites_child_id_card_id_key`(`child_id`, `card_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
