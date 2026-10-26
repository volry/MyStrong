// One-time: the coach's program "ЦК1" from her spreadsheet (sheet "ЦК1": three
// trainings × six microcycles; sheet "деталі": RIR and rest), written as Vova's
// active program. Exercises missing from the library are created under the
// coach's name; the program that was active is switched off, its history kept.
// Ran on 2026-10-26; a rerun stops if the program is already there.
//
//   node scripts/import-ck1.mjs [--dry-run]
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";

const DRY = process.argv.includes("--dry-run");
initializeApp({ projectId: "mystrong-vvr-2026" });
const db = getFirestore("default");

const CLIENT = "df7534fd-a9d1-4e30-ac5a-fc7f180cfdb1"; // v.v.ryzhuk@gmail.com
const COACH = "e25106c2-66e7-4826-b638-548c3535accc"; // svj.karina@gmail.com
const NOW = new Date().toISOString();

// Existing library entries that are the same exercise.
const EXISTING = {
  hammer: "14a8b7a5-d812-462e-a053-d3601620e267", // Молотки з гантелями
  squat: "4ecda1b2-7606-45df-8679-09218720294c", // Присідання зі штангою
  rdl: "4ff4f96a-474d-4a48-b614-2f358ac394fa", // Румунська тяга
  bulgarian: "e6997353-fa20-46eb-9aa4-f4526101a81f", // Болгарські випади
  reverseFly: "9e43a971-0418-49a4-a7c4-25493e99118e", // Розведення в тренажері на задню дельту
};

// New entries, named as the coach wrote them.
const NEW = {
  latWide: ["Тяга вертикального блока широким хватом", "back"],
  smithIncline30: ["Жим у тренажері Сміта на лаві з нахилом 30°", "chest"],
  rowNarrow: ["Тяга нижнього блока вузьким хватом", "back"],
  benchRaise: ["Підйоми руки в сторону на лаві, по одній руці", "shoulders"],
  ropePushdown: ["Розгинання на трицепс у кросовері з канатом", "arms"],
  bodySaw: ["Body saw планка", "core"],
  seatedCurl: ["Згинання ніг сидячи в тренажері", "legs"],
  calfMachine: ["Підйоми на носки в блочному тренажері", "legs"],
  pallof: ["Pallof press у кросовері", "core"],
  smith45: ["Жим у тренажері Сміта на лаві з нахилом 45°", "shoulders"],
  leverRow: ["Тяга у важільному тренажері з упором у груди, паралельний хват", "back"],
  machineLateral: ["Підйоми рук у сторони в тренажері", "shoulders"],
  inclineCurl: ["Згинання рук з гантелями на похилій лаві 45–60°", "arms"],
  overheadRope: ["Розгинання з-за голови в кросовері з канатом", "arms"],
  obliqueMachine: ["Косі скручування в тренажері", "core"],
};

const library = new Map((await db.collection("exercises").get()).docs.map((d) => [d.get("name").toLowerCase(), d.id]));
const ids = { ...EXISTING };
const newExercises = [];
for (const [key, [name, muscle]] of Object.entries(NEW)) {
  const found = library.get(name.toLowerCase());
  if (found) ids[key] = found;
  else {
    const id = db.collection("exercises").doc().id;
    ids[key] = id;
    newExercises.push([id, { name, youtube_url: null, description: null, muscle_group: muscle, created_by: COACH, created_at: NOW }]);
  }
}

// sets × reps "low–high": target is the low end, the range goes in the note.
const reps = (key, sets, lo, hi) => ({ key, sets, reps: lo, time: null, note: `${lo}–${hi} повторів, 1–2 в запасі` });
const hold = (key, sets, lo, hi) => ({ key, sets, reps: null, time: lo, note: `${lo}–${hi} с` });

const DAYS = [
  {
    title: "Спина, груди, руки",
    items: [
      reps("latWide", 3, 6, 8),
      reps("smithIncline30", 3, 6, 8),
      reps("rowNarrow", 3, 8, 10),
      reps("benchRaise", 3, 10, 12),
      reps("ropePushdown", 3, 8, 10),
      reps("hammer", 3, 8, 10),
      hold("bodySaw", 3, 30, 40),
    ],
  },
  {
    title: "Ноги",
    items: [
      reps("squat", 3, 6, 8),
      reps("rdl", 3, 6, 8),
      reps("bulgarian", 3, 10, 12),
      reps("seatedCurl", 3, 10, 12),
      reps("calfMachine", 2, 12, 15),
      reps("pallof", 3, 10, 12),
    ],
  },
  {
    title: "Плечі, спина, руки",
    items: [
      reps("smith45", 3, 8, 10),
      reps("leverRow", 3, 8, 10),
      reps("reverseFly", 3, 12, 15),
      reps("machineLateral", 3, 10, 12),
      reps("inclineCurl", 3, 8, 12),
      reps("overheadRope", 3, 10, 12),
      reps("obliqueMachine", 3, 12, 15),
    ],
  },
];

const days = [];
for (let week = 1; week <= 6; week++) {
  DAYS.forEach((d, i) =>
    days.push({
      id: randomUUID(),
      week_no: week,
      day_no: i + 1,
      title: d.title,
      warmup: null,
      cooldown: null,
      items: d.items.map((it) => ({
        id: randomUUID(),
        exercise_id: ids[it.key],
        target_sets: it.sets,
        target_reps: it.reps,
        target_weight: null,
        target_time_sec: it.time,
        target_rpe: null,
        coach_notes: it.note,
      })),
    }),
  );
}

const program = {
  client_id: CLIENT,
  coach_id: COACH,
  created_by: COACH,
  name: "ЦК1 — 6 тижнів",
  notes:
    "1–2 RIR: у кожному підході залишається 1–2 повторення в запасі.\n" +
    "Відпочинок: базові вправи 2,5–3 хв, ізоляція 1 хв.\n" +
    "6 мікроциклів (тижнів) по 3 тренування.",
  start_date: NOW.slice(0, 10),
  is_active: true,
  activated_by: COACH,
  review_status: "approved",
  coach_feedback: null,
  submitted_at: null,
  reviewed_at: null,
  reviewed_by: null,
  created_at: NOW,
  days,
};

const existing = await db.collection("programs").where("client_id", "==", CLIENT).where("name", "==", program.name).get();
if (!existing.empty) {
  console.log(`"${program.name}" is already there (${existing.docs[0].id}), nothing to do`);
  process.exit(0);
}

const active = (await db.collection("programs").where("client_id", "==", CLIENT).where("is_active", "==", true).get()).docs;
const programRef = db.collection("programs").doc();

console.log(`new exercises: ${newExercises.length}`);
newExercises.forEach(([, e]) => console.log(`  + ${e.name} (${e.muscle_group})`));
console.log(`program "${program.name}": ${days.length} days, ${days.reduce((n, d) => n + d.items.length, 0)} items`);
console.log(`deactivate: ${active.map((d) => d.get("name")).join(", ") || "none"}`);
if (DRY) process.exit(0);

const batch = db.batch();
for (const [id, e] of newExercises) batch.set(db.doc(`exercises/${id}`), e);
for (const d of active) batch.update(d.ref, { is_active: false, activated_by: COACH });
batch.set(programRef, program);
await batch.commit();
console.log("done, program id", programRef.id);
