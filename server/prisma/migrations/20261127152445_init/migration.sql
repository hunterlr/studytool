-- CreateTable
CREATE TABLE `st_editions` (
    `id` CHAR(36) NOT NULL,
    `subject` VARCHAR(8) NOT NULL,
    `name` VARCHAR(40) NOT NULL,
    `publisher` VARCHAR(80) NOT NULL,

    UNIQUE INDEX `st_editions_subject_name_key`(`subject`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_textbooks` (
    `id` CHAR(36) NOT NULL,
    `subject` VARCHAR(8) NOT NULL,
    `edition_id` CHAR(36) NOT NULL,
    `grade` INTEGER NOT NULL,
    `term` VARCHAR(2) NOT NULL,
    `revision` VARCHAR(20) NOT NULL,
    `title` VARCHAR(120) NOT NULL,

    UNIQUE INDEX `st_textbooks_subject_grade_term_edition_id_revision_key`(`subject`, `grade`, `term`, `edition_id`, `revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_units` (
    `id` CHAR(36) NOT NULL,
    `textbook_id` CHAR(36) NOT NULL,
    `no` INTEGER NOT NULL,
    `title` VARCHAR(80) NOT NULL,

    INDEX `st_units_textbook_id_idx`(`textbook_id`),
    INDEX `st_units_textbook_id_title_idx`(`textbook_id`, `title`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_lessons` (
    `id` CHAR(36) NOT NULL,
    `textbook_id` CHAR(36) NOT NULL,
    `unit_id` CHAR(36) NOT NULL,
    `no` INTEGER NOT NULL,
    `title` VARCHAR(80) NOT NULL,
    `word_count` INTEGER NOT NULL DEFAULT 0,

    INDEX `st_lessons_textbook_id_idx`(`textbook_id`),
    INDEX `st_lessons_unit_id_idx`(`unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_words` (
    `id` CHAR(36) NOT NULL,
    `lesson_id` CHAR(36) NOT NULL,
    `textbook_id` CHAR(36) NOT NULL,
    `subject` VARCHAR(8) NOT NULL,
    `order` INTEGER NOT NULL,
    `text` VARCHAR(200) NOT NULL,
    `pinyin` VARCHAR(200) NULL,
    `phonetic` VARCHAR(120) NULL,
    `meaning` VARCHAR(300) NULL,
    `sentence` VARCHAR(500) NULL,
    `answers` JSON NULL,
    `hint` VARCHAR(300) NULL,
    `audio_path` VARCHAR(255) NULL,

    INDEX `st_words_lesson_id_idx`(`lesson_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_import_log` (
    `id` CHAR(36) NOT NULL,
    `file` VARCHAR(255) NOT NULL,
    `target` VARCHAR(20) NOT NULL,
    `textbook_title` VARCHAR(120) NOT NULL,
    `count` INTEGER NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `by` VARCHAR(40) NOT NULL,

    INDEX `st_import_log_at_idx`(`at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_families` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(40) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_members` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `openid` VARCHAR(64) NOT NULL,
    `role` VARCHAR(10) NOT NULL,
    `child_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `st_members_openid_key`(`openid`),
    INDEX `st_members_family_id_idx`(`family_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_children` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `nickname` VARCHAR(20) NOT NULL,
    `grade` INTEGER NOT NULL,
    `term` VARCHAR(2) NOT NULL,
    `enroll_year` INTEGER NOT NULL,
    `textbooks` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deleted` BOOLEAN NOT NULL DEFAULT false,

    INDEX `st_children_family_id_idx`(`family_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_entitlements` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `plan` VARCHAR(10) NOT NULL,
    `start_at` DATETIME(3) NOT NULL,
    `expire_at` DATETIME(3) NOT NULL,
    `source` VARCHAR(20) NULL,

    UNIQUE INDEX `st_entitlements_family_id_key`(`family_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `st_textbooks` ADD CONSTRAINT `st_textbooks_edition_id_fkey` FOREIGN KEY (`edition_id`) REFERENCES `st_editions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_units` ADD CONSTRAINT `st_units_textbook_id_fkey` FOREIGN KEY (`textbook_id`) REFERENCES `st_textbooks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_lessons` ADD CONSTRAINT `st_lessons_textbook_id_fkey` FOREIGN KEY (`textbook_id`) REFERENCES `st_textbooks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_lessons` ADD CONSTRAINT `st_lessons_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `st_units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_words` ADD CONSTRAINT `st_words_lesson_id_fkey` FOREIGN KEY (`lesson_id`) REFERENCES `st_lessons`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_words` ADD CONSTRAINT `st_words_textbook_id_fkey` FOREIGN KEY (`textbook_id`) REFERENCES `st_textbooks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_members` ADD CONSTRAINT `st_members_family_id_fkey` FOREIGN KEY (`family_id`) REFERENCES `st_families`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_children` ADD CONSTRAINT `st_children_family_id_fkey` FOREIGN KEY (`family_id`) REFERENCES `st_families`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `st_entitlements` ADD CONSTRAINT `st_entitlements_family_id_fkey` FOREIGN KEY (`family_id`) REFERENCES `st_families`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
