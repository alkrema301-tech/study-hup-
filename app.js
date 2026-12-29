// ================================
// STUDY HUB - SUPABASE
// ================================

const SUPABASE_URL = "https://eaiaemcxoigiatsfstst.supabase.co";
const SUPABASE_KEY = "sb_publishable_Kjgk3DD4jAEjzYcaIHhC5g_hqjX2ILJ";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let me = null;
let exams = [];
let activeExam = null;
let answers = {};
let authMode = "login";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3000);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

async function request(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// ================================
// AUTH
// ================================

function setMode(mode) {
  authMode = mode;

  $$(".tab").forEach(b =>
    b.classList.toggle("active", b.dataset.auth === mode)
  );

  $("#nameWrap").classList.toggle("hide", mode !== "register");

  $("#authForm button").textContent =
    mode === "login" ? "دخول" : "إنشاء الحساب";
}

$$(".tab").forEach(b =>
  b.addEventListener("click", () => setMode(b.dataset.auth))
);

$("#authForm").onsubmit = async e => {
  e.preventDefault();

  const f = new FormData(e.target);
  const email = f.get("email");
  const password = f.get("password");

  try {
    let result;

    if (authMode === "register") {
      result = await db.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: f.get("name") }
        }
      });

      if (result.error) throw result.error;

      if (!result.data.session) {
        toast("تم التسجيل. تحقق من بريدك الإلكتروني.");
        return;
      }
    } else {
      result = await db.auth.signInWithPassword({
        email,
        password
      });

      if (result.error) throw result.error;
    }

    await start();

  } catch (err) {
    toast(err.message);
  }
};

// ================================
// START
// ================================

async function start() {
  try {
    const { data: { user }, error } = await db.auth.getUser();

    if (error || !user) return;

    let profile = await request(
      db.from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle()
    );

    if (!profile) {
      profile = await request(
        db.from("profiles")
          .insert({
            id: user.id,
            email: user.email,
            full_name: user.user_metadata?.full_name || "طالب",
            role: "student"
          })
          .select()
          .single()
      );
    }

    me = profile;

    $("#auth").classList.add("hide");
    $("#app").classList.remove("hide");
    $("#logout").classList.remove("hide");

    $("#hello").textContent = "أهلاً، " + me.full_name;

    $("#adminNav").classList.toggle(
      "hide",
      me.role !== "admin"
    );

    page("home");

  } catch (err) {
    toast("خطأ الحساب: " + err.message);
  }
}

$("#logout").onclick = async () => {
  await db.auth.signOut();
  location.reload();
};

// ================================
// NAVIGATION
// ================================

function page(name) {
  $$(".page").forEach(p => p.classList.add("hide"));

  const target = $("#" + name + "Page");

  if (!target) return;

  target.classList.remove("hide");

  $$(".nav").forEach(b =>
    b.classList.toggle("active", b.dataset.page === name)
  );

  const loaders = {
    home: loadHome,
    materials: loadMaterials,
    exams: loadExams,
    profile: loadProfile,
    admin: loadAdmin
  };

  if (loaders[name]) loaders[name]();
}

$$(".nav").forEach(b =>
  b.addEventListener("click", () => page(b.dataset.page))
);

$$("[data-open]").forEach(b =>
  b.addEventListener("click", () => page(b.dataset.open))
);

// ================================
// HOME
// ================================

async function loadHome() {
  try {
    const data = await request(
      db.from("announcements")
        .select("*")
        .eq("published", true)
        .order("created_at", { ascending: false })
    );

    $("#announcements").innerHTML = data.map(a => `
      <div class="row">
        <div class="info">
          <b>${esc(a.title)}</b>
          <small>${esc(a.content)}</small>
        </div>
      </div>
    `).join("") || "<p>لا توجد إعلانات.</p>";

  } catch (e) {
    toast(e.message);
  }
}

// ================================
// MATERIALS
// ================================

async function loadMaterials() {
  try {
    const data = await request(
      db.from("materials")
        .select("*")
        .eq("published", true)
        .order("created_at", { ascending: false })
    );

    $("#materials").innerHTML = data.map(m => `
      <div class="row">
        <div class="info">
          <b>${esc(m.title)}</b>
          <small>${esc(m.description)}</small>
        </div>
        <button data-download="${esc(m.id)}">فتح الملزمة</button>
      </div>
    `).join("") || "<p>لا توجد ملازم حالياً.</p>";

  } catch (e) {
    toast(e.message);
  }
}

$("#materials").onclick = async e => {
  const id = e.target.dataset.download;
  if (!id) return;

  try {
    const item = await request(
      db.from("materials")
        .select("file_url")
        .eq("id", id)
        .single()
    );

    if (!item.file_url) {
      throw Error("رابط الملف غير موجود");
    }

    window.open(item.file_url, "_blank");

  } catch (e) {
    toast(e.message);
  }
};

// ================================
// EXAMS
// ================================

async function loadExams() {
  try {
    const data = await request(
      db.from("exams")
        .select("*,exam_questions(*)")
        .eq("published", true)
        .order("created_at", { ascending: false })
    );

    exams = data;

    $("#exams").innerHTML = exams.map(ex => `
      <div class="row">
        <div class="info">
          <b>${esc(ex.title)}</b>
          <small>${esc(ex.description)}</small>
        </div>
        <button data-start="${esc(ex.id)}">ابدأ الامتحان</button>
      </div>
    `).join("") || "<p>لا توجد امتحانات.</p>";

  } catch (e) {
    toast(e.message);
  }
}

$("#exams").onclick = e => {
  const id = e.target.dataset.start;
  if (!id) return;

  activeExam = exams.find(x => x.id === id);

  activeExam.exam_questions.sort(
    (a, b) => a.question_order - b.question_order
  );

  answers = {};
  showQuestion(0);
};

function showQuestion(index) {
  const questions = activeExam.exam_questions;
  const q = questions[index];

  $("#quiz").classList.remove("hide");

  $("#quiz").innerHTML = `
    <h3>${esc(activeExam.title)}</h3>
    <p>السؤال ${index + 1} من ${questions.length}</p>

    <h3>${esc(q.question)}</h3>

    ${(q.options || []).map((o, i) => `
      <button class="answer ${answers[index] === i ? "chosen" : ""}"
        data-answer="${i}">
        ${esc(o)}
      </button>
    `).join("")}

    <button class="primary" id="nextQuestion">
      ${index === questions.length - 1 ? "إنهاء" : "التالي"}
    </button>
  `;

  $$("[data-answer]").forEach(b => {
    b.onclick = () => {
      answers[index] = Number(b.dataset.answer);
      showQuestion(index);
    };
  });

  $("#nextQuestion").onclick = async () => {
    if (answers[index] === undefined) {
      return toast("اختر إجابة أولاً");
    }

    if (index < questions.length - 1) {
      showQuestion(index + 1);
    } else {
      await finishExam();
    }
  };
}

async function finishExam() {
  try {
    const questions = activeExam.exam_questions;

    const keys = await request(
      db.from("exam_answer_keys")
        .select("question_id,correct_option")
        .in("question_id", questions.map(q => q.id))
    );

    const correct = new Map(
      keys.map(k => [k.question_id, k.correct_option])
    );

    const score = questions.reduce((total, q, i) =>
      total + (answers[i] === correct.get(q.id) ? 1 : 0), 0
    );

    const percentage = Math.round(score / questions.length * 100);

    await request(
      db.from("results").insert({
        student_id: me.id,
        exam_id: activeExam.id,
        score: percentage
      })
    );

    $("#quiz").innerHTML = `
      <h2>انتهى الامتحان</h2>
      <h1>نتيجتك: ${percentage}/100</h1>
      <p>الإجابات الصحيحة: ${score} من ${questions.length}</p>
      <button class="primary" id="closeQuiz">إغلاق</button>
    `;

    $("#closeQuiz").onclick = () =>
      $("#quiz").classList.add("hide");

  } catch (e) {
    toast("تعذر حفظ النتيجة: " + e.message);
  }
}

// ================================
// PROFILE
// ================================

async function loadProfile() {
  const f = $("#profileForm");

  f.elements.name.value = me.full_name || "";
  f.elements.college.value = me.college || "";
  f.elements.department.value = me.department || "";
  f.elements.stage.value = me.stage || "";

  if (me.university_id) {
    try {
      const university = await request(
        db.from("universities")
          .select("name")
          .eq("id", me.university_id)
          .maybeSingle()
      );

      f.elements.university.value = university?.name || "";
    } catch (e) {}
  }
}

$("#profileForm").onsubmit = async e => {
  e.preventDefault();

  const f = new FormData(e.target);

  try {
    const universityName = f.get("university");

    let universityId = null;

    if (universityName) {
      const university = await request(
        db.from("universities")
          .select("id")
          .eq("name", universityName)
          .maybeSingle()
      );

      if (!university) {
        throw Error("الجامعة غير موجودة في قاعدة البيانات");
      }

      universityId = university.id;
    }

    await request(
      db.from("profiles")
        .update({
          full_name: f.get("name"),
          university_id: universityId,
          college: f.get("college"),
          department: f.get("department"),
          stage: f.get("stage")
        })
        .eq("id", me.id)
    );

    await start();
    toast("تم حفظ البيانات");

  } catch (e) {
    toast(e.message);
  }
};

// ================================
// ADMIN
// ================================

async function loadAdmin() {
  if (me.role !== "admin") {
    toast("ليس لديك صلاحية الإدارة");
    page("home");
    return;
  }

  try {
    const [students, materials, exams] = await Promise.all([
      request(db.from("profiles").select("id", {count:"exact",head:true})),
      request(db.from("materials").select("id", {count:"exact",head:true})),
      request(db.from("exams").select("id", {count:"exact",head:true}))
    ]);

    $("#stats").innerHTML = `
      <div><b>${students.count || 0}</b><small>الطلاب</small></div>
      <div><b>${materials.count || 0}</b><small>الملازم</small></div>
      <div><b>${exams.count || 0}</b><small>الامتحانات</small></div>
    `;

  } catch (e) {
    toast(e.message);
  }
}

// ================================
// ADMIN ANNOUNCEMENTS
// ================================

$("#announcementForm").onsubmit = async e => {
  e.preventDefault();

  try {
    const f = new FormData(e.target);

    await request(
      db.from("announcements").insert({
        title: f.get("title"),
        content: f.get("body"),
        published: true
      })
    );

    e.target.reset();
    toast("تم نشر الإعلان");
    loadHome();

  } catch (e) {
    toast(e.message);
  }
};

// ================================
// INIT
// ================================

db.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    location.reload();
  }
});

start();
