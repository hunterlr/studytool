-- CreateTable
CREATE TABLE `st_mistakes` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `child_id` CHAR(36) NOT NULL,
    `subject` VARCHAR(8) NOT NULL,
    `images` JSON NOT NULL,
    `stem` TEXT NULL,
    `my_answer` TEXT NULL,
    `correct_answer` TEXT NULL,
    `reason_tag` VARCHAR(20) NOT NULL,
    `hint` TEXT NULL,
    `hint_source` VARCHAR(10) NULL,
    `status` VARCHAR(10) NOT NULL,
    `redo_streak` INTEGER NOT NULL DEFAULT 0,
    `due_at` DATETIME(3) NULL,
    `redo_log` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted` BOOLEAN NOT NULL DEFAULT false,

    INDEX `st_mistakes_family_id_child_id_status_due_at_idx`(`family_id`, `child_id`, `status`, `due_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_files` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `path` VARCHAR(255) NOT NULL,
    `mime` VARCHAR(60) NOT NULL,
    `size` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `st_files_family_id_kind_idx`(`family_id`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `st_reason_tags` (
    `id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `name` VARCHAR(20) NOT NULL,
    `order` INTEGER NOT NULL DEFAULT 0,
    `deleted` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `st_reason_tags_family_id_name_key`(`family_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
