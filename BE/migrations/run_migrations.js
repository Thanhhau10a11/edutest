/**
 * Idempotent Database Migration Runner for EduTest (Local & VPS)
 * Usage:
 *   cd BE && npm run migrate
 *   (or: node migrations/run_migrations.js)
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { sequelize } = require('../src/config/database');

async function columnExists(tableName, columnName) {
  const [rows] = await sequelize.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tableName AND COLUMN_NAME = :columnName`,
    { replacements: { tableName, columnName } }
  );
  return rows.length > 0;
}

async function tableExists(tableName) {
  const [rows] = await sequelize.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tableName`,
    { replacements: { tableName } }
  );
  return rows.length > 0;
}

const migrations = [
  {
    name: '001_add_10_features_schema',
    async up() {
      // 1. questions.topic & questions.difficulty
      if (!(await columnExists('questions', 'topic'))) {
        console.log('  + Adding column questions.topic ...');
        await sequelize.query(
          `ALTER TABLE \`questions\` ADD COLUMN \`topic\` VARCHAR(150) NULL DEFAULT NULL AFTER \`subject_id\``
        );
      }
      if (!(await columnExists('questions', 'difficulty'))) {
        console.log('  + Adding column questions.difficulty ...');
        await sequelize.query(
          `ALTER TABLE \`questions\` ADD COLUMN \`difficulty\` ENUM('nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao') NOT NULL DEFAULT 'thong_hieu' AFTER \`topic\``
        );
      }

      // 2. exams.status & exams.matrix_config
      if (!(await columnExists('exams', 'status'))) {
        console.log('  + Adding column exams.status ...');
        await sequelize.query(
          `ALTER TABLE \`exams\` ADD COLUMN \`status\` ENUM('draft', 'published') NOT NULL DEFAULT 'published' AFTER \`is_active\``
        );
      }
      if (!(await columnExists('exams', 'matrix_config'))) {
        console.log('  + Adding column exams.matrix_config ...');
        await sequelize.query(
          `ALTER TABLE \`exams\` ADD COLUMN \`matrix_config\` JSON NULL DEFAULT NULL AFTER \`status\``
        );
      }

      // 3. exam_attempts.teacher_note & teacher_note_updated_at
      if (!(await columnExists('exam_attempts', 'teacher_note'))) {
        console.log('  + Adding column exam_attempts.teacher_note ...');
        await sequelize.query(
          `ALTER TABLE \`exam_attempts\` ADD COLUMN \`teacher_note\` TEXT NULL DEFAULT NULL AFTER \`earned_points\``
        );
      }
      if (!(await columnExists('exam_attempts', 'teacher_note_updated_at'))) {
        console.log('  + Adding column exam_attempts.teacher_note_updated_at ...');
        await sequelize.query(
          `ALTER TABLE \`exam_attempts\` ADD COLUMN \`teacher_note_updated_at\` DATETIME NULL DEFAULT NULL AFTER \`teacher_note\``
        );
      }

      // 4. cheat_logs table
      if (!(await tableExists('cheat_logs'))) {
        console.log('  + Creating table cheat_logs ...');
        await sequelize.query(`
          CREATE TABLE \`cheat_logs\` (
            \`id\` INT NOT NULL AUTO_INCREMENT,
            \`exam_id\` INT NOT NULL,
            \`class_id\` INT NULL DEFAULT NULL,
            \`student_id\` INT NOT NULL,
            \`event_type\` VARCHAR(60) NOT NULL DEFAULT 'tab_switch',
            \`reason\` TEXT NULL,
            \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (\`id\`),
            INDEX \`idx_cheat_exam_class\` (\`exam_id\`, \`class_id\`),
            INDEX \`idx_cheat_student\` (\`student_id\`),
            CONSTRAINT \`fk_cheat_exam\` FOREIGN KEY (\`exam_id\`) REFERENCES \`exams\` (\`id\`) ON DELETE CASCADE,
            CONSTRAINT \`fk_cheat_student\` FOREIGN KEY (\`student_id\`) REFERENCES \`students\` (\`id\`) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
      }

      // 5. audit_logs table
      if (!(await tableExists('audit_logs'))) {
        console.log('  + Creating table audit_logs ...');
        await sequelize.query(`
          CREATE TABLE \`audit_logs\` (
            \`id\` INT NOT NULL AUTO_INCREMENT,
            \`actor_id\` INT NULL DEFAULT NULL,
            \`actor_role\` ENUM('admin', 'teacher', 'student', 'system') NOT NULL DEFAULT 'system',
            \`actor_name\` VARCHAR(120) NULL DEFAULT NULL,
            \`action\` VARCHAR(100) NOT NULL,
            \`entity_type\` VARCHAR(60) NULL DEFAULT NULL,
            \`entity_id\` INT NULL DEFAULT NULL,
            \`details\` TEXT NULL,
            \`ip_address\` VARCHAR(64) NULL DEFAULT NULL,
            \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (\`id\`),
            INDEX \`idx_audit_role_action\` (\`actor_role\`, \`action\`),
            INDEX \`idx_audit_created\` (\`created_at\`)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
      }

      // 6. Backfill default topic & balanced difficulties for legacy questions missing topic
      await sequelize.query(`
        UPDATE \`questions\` q
        LEFT JOIN \`subjects\` s ON q.subject_id = s.id
        SET q.topic = COALESCE(NULLIF(q.topic, ''), CONCAT('Chuyên đề ', COALESCE(s.name, 'Tổng hợp')))
        WHERE q.topic IS NULL OR q.topic = ''
      `);
    }
  },
  {
    name: '002_add_true_false_short_answer',
    async up() {
      console.log('  + Expanding questions.question_type ENUM to include true_false & short_answer ...');
      await sequelize.query(`
        ALTER TABLE \`questions\`
        MODIFY COLUMN \`question_type\` ENUM('single_choice', 'multiple_choice', 'true_false', 'short_answer') NOT NULL DEFAULT 'single_choice'
      `);

      if (!(await columnExists('questions', 'correct_answer_text'))) {
        console.log('  + Adding column questions.correct_answer_text ...');
        await sequelize.query(`
          ALTER TABLE \`questions\`
          ADD COLUMN \`correct_answer_text\` VARCHAR(500) NULL DEFAULT NULL AFTER \`question_type\`
        `);
      }

      if (!(await columnExists('attempt_details', 'answer_text'))) {
        console.log('  + Adding column attempt_details.answer_text ...');
        await sequelize.query(`
          ALTER TABLE \`attempt_details\`
          ADD COLUMN \`answer_text\` TEXT NULL DEFAULT NULL AFTER \`selected_option_id\`
        `);
      }
    }
  }
];

async function run() {
  console.log('===============================================');
  console.log('  EduTest Database Migration Runner');
  console.log('===============================================');

  try {
    await sequelize.authenticate();
    console.log('✅ Connected to MySQL database.');

    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`migration_name\` VARCHAR(255) NOT NULL UNIQUE,
        \`applied_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const [appliedRows] = await sequelize.query(`SELECT migration_name FROM \`schema_migrations\``);
    const appliedSet = new Set(appliedRows.map((r) => r.migration_name));

    for (const mig of migrations) {
      if (appliedSet.has(mig.name)) {
        console.log(`⏭️  Skipping already applied migration: ${mig.name}`);
        continue;
      }
      console.log(`🚀 Running migration: ${mig.name} ...`);
      await mig.up();
      await sequelize.query(
        `INSERT INTO \`schema_migrations\` (migration_name) VALUES (:name)`,
        { replacements: { name: mig.name } }
      );
      console.log(`✅ Completed migration: ${mig.name}`);
    }

    console.log('\n🎉 All migrations are up to date!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  }
}

run();
