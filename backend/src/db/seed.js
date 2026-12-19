const bcrypt = require('bcryptjs');
const { openDb } = require('./index');

// Synthetic demo data only. No real personal data may be used in this project.
// Every demo account uses the same password.
const DEMO_PASSWORD = 'Demo1234!';

const USERS = [
  { key: 'parent', name: 'Deniz Örnek', email: 'parent@demo.test', role: 'parent' },
  { key: 'child', name: 'Ege Örnek', email: 'child@demo.test', role: 'child' },
  { key: 'teacher', name: 'Selin Öğretmen', email: 'teacher@demo.test', role: 'specialist', specialistType: 'teacher' },
  { key: 'psychologist', name: 'Murat Psikolog', email: 'psychologist@demo.test', role: 'specialist', specialistType: 'psychologist' },
  // Registered but not linked to the child: useful for testing M2 access rules.
  { key: 'doctor', name: 'Aylin Doktor', email: 'doctor@demo.test', role: 'specialist', specialistType: 'doctor' },
];

function seed(db) {
  const insertUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, role, specialist_type)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insertChild = db.prepare(
    'INSERT INTO children (parent_id, user_id, name, birth_date) VALUES (?, ?, ?, ?)'
  );
  const linkSpecialist = db.prepare(
    'INSERT INTO child_specialists (child_id, specialist_id) VALUES (?, ?)'
  );
  const insertEvent = db.prepare(
  `INSERT INTO events (child_id, created_by, title, starts_at, ends_at)
   VALUES (?, ?, ?, ?, ?)`
);
  const insertTask = db.prepare(`
  INSERT INTO tasks
    (child_id, assigned_by, title, description, area, due_date, completed_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

  const insertEntry = db.prepare(
    `INSERT INTO entries (child_id, specialist_id, entry_date, body, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  const run = db.transaction(() => {
    db.exec('DELETE FROM summary_feedback; DELETE FROM entries; DELETE FROM tasks; DELETE FROM events; DELETE FROM child_specialists; DELETE FROM children; DELETE FROM users;');
    const ids = {};
    for (const u of USERS) {
      // Hashed once per account, so each account gets its own salt and hash.
      const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
      ids[u.key] = insertUser.run(u.name, u.email, passwordHash, u.role, u.specialistType || null).lastInsertRowid;
    }

    const childId = insertChild.run(ids.parent, ids.child, 'Ege Örnek', '2018-04-12').lastInsertRowid;
    linkSpecialist.run(childId, ids.teacher);
    linkSpecialist.run(childId, ids.psychologist);
    // M3: demo events for the week of 2026-11-16.
    insertEvent.run(childId, ids.parent, 'Haftalık planlama', '2026-11-16T09:00', '2026-11-16T09:30');
    insertEvent.run(childId, ids.teacher, 'Okuma ve dil çalışması', '2026-11-17T10:00', '2026-11-17T11:00');
    insertEvent.run(childId, ids.psychologist, 'Psikolog görüşmesi', '2026-11-19T14:00', '2026-11-19T15:00');
    insertEvent.run(childId, ids.parent, 'Aile etkinliği: parkta oyun', '2026-11-21T11:00', '2026-11-21T12:00');

    const demoTasks = [
  {
    assignedBy: ids.parent,
    title: 'Hikaye anlatma',
    description: 'Resimlere bakarak kısa bir hikaye anlat.',
    area: 'language',
    dueDate: '2026-11-16',
    completedAt: null,
  },
  {
    assignedBy: ids.teacher,
    title: 'Şekilleri eşleştirme',
    description: 'Benzer şekilleri doğru kutularla eşleştir.',
    area: 'cognitive',
    dueDate: '2026-11-17',
    completedAt: null,
  },
  {
    assignedBy: ids.parent,
    title: 'Düğme ilikleme',
    description: 'Gömlekteki üç düğmeyi ilikle.',
    area: 'motor',
    dueDate: '2026-11-18',
    completedAt: null,
  },
  {
    assignedBy: ids.psychologist,
    title: 'Duyguları tanıma',
    description: 'Resimlerdeki kişilerin duygularını söyle.',
    area: 'social_emotional',
    dueDate: '2026-11-19',
    completedAt: '2026-11-13 10:30:00',
  },
  {
    assignedBy: ids.parent,
    title: 'El yıkama',
    description: 'Yemekten önce ellerini sabunla yıka.',
    area: 'self_care',
    dueDate: '2026-11-20',
    completedAt: '2026-11-13 11:00:00',
  },
  {
    assignedBy: ids.teacher,
    title: 'Kelime çalışması',
    description: 'Beş yeni kelime öğren ve cümlede kullan.',
    area: 'language',
    dueDate: '2026-11-21',
    completedAt: '2026-11-13 12:00:00',
  },
];

for (const task of demoTasks) {
  insertTask.run(
    childId,
    task.assignedBy,
    task.title,
    task.description,
    task.area,
    task.dueDate,
    task.completedAt
  );
}

    // M5: observation entries from the two linked specialists. The second
    // teacher entry has been edited, so the "düzenlendi" label is visible.
    insertEntry.run(childId, ids.teacher, '2026-11-17',
      'Okuma çalışmasında üç kısa cümleyi yardımsız okudu. Uzun kelimelerde heceleyerek ilerliyor.',
      '2026-11-17 12:00:00', null);
    insertEntry.run(childId, ids.psychologist, '2026-11-19',
      'Görüşmede duygularını resimler üzerinden anlattı. Sıra beklemede zorlandığı anlar oldu.',
      '2026-11-19 16:00:00', null);
    insertEntry.run(childId, ids.teacher, '2026-11-24',
      'Şekil eşleştirme etkinliğini tamamladı ve arkadaşına nasıl yaptığını gösterdi.',
      '2026-11-24 13:00:00', '2026-11-25 09:30:00');
  });

  run();
}

if (require.main === module) {
  const db = openDb();
  seed(db);
  db.close();
  console.log(`Seeded ${USERS.length} demo users. Password for all: ${DEMO_PASSWORD}`);
}

module.exports = { seed, DEMO_PASSWORD, USERS };
