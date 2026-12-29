// =====================================
// STUDY HUB - SUPABASE
// =====================================

const SUPABASE_URL = "https://eaiaemcxoigiatsfstst.supabase.co";
const SUPABASE_KEY = "sb_publishable_Kjgk3DD4jAEjzYcaIHhC5g_hqjX2ILJ";

const db = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let me = null;
let authMode = "login";
let examList = [];
let activeExam = null;
let answers = {};

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2500);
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

// =====================================
// AUTHENTICATION
// =====================================

function setMode(mode) {
  authMode = mode;

  $$(".tab").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.auth === mode
    );
  });

  $("#nameWrap").classList.toggle(
    "hide",
    mode !== "register"
  );

  $("#authForm button").textContent =
    mode === "login" ? "دخول" : "إنشاء الحساب";
}

$$(".tab").forEach(button => {
  button.onclick = () => setMode(button.dataset.auth);
});

$("#authForm").onsubmit = async event => {
  event.preventDefault();

  const form = new FormData(event.target);
  const email = form.get("email").trim();
  const password = form.get("password");
  const name = form.get("name")?.trim() || "";

  try {
    if (authMode === "register") {
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name
          }
        }
      });

      if (error) throw error;

      if (!data.session) {
        toast("تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتفعيل الحساب.");
        return;
      }

      toast("تم إنشاء الحساب بنجاح");

    } else {
      const { error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;
    }

    await start();

  } catch (error) {
    toast(error.message);
  }
};

// =====================================
// USER SESSION
// =====================================

async function start() {
  try {
    const { data: { user }, error } =
      await db.auth.getUser();

    if (error) throw error;
    if (!user) throw new Error("يجب تسجيل الدخول");

    const { data, error: profileError } =
      await db
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

    if (profileError) throw profileError;

    me = {
      ...data,
      email: user.email
    };

    $("#auth").classList.add("hide");
    $("#app").classList.remove("hide");
    $("#logout").classList.remove("hide");

    $("#hello").textContent =
      "أهلاً، " + (me.full_name || "طالب");

    $("#adminNav").classList.toggle(
      "hide",
      me.role !== "admin"
    );

    fillProfile();
    await loadHome();

  } catch (error) {
    console.error(error);
    $("#auth").classList.remove("hide");
    $("#app").classList.add("hide");
    $("#logout").classList.add("hide");
  }
}

$("#logout").onclick = async () => {
  await db.auth.signOut();
  location.reload();
};

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    me = null;
  }
});

start();

// =====================================
// NAVIGATION
// =====================================

function page(name) {
  $$(".page").forEach(section => {
    section.classList.add("hide");
  });

  const target = $("#" + name + "Page");
  if (target) target.classList.remove("hide");

  $$(".nav").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === name
    );
  });

  if (name === "materials") loadMaterials();
  if (name === "exams") loadExams();
  if (name === "admin") loadStats();
}

$$(".nav").forEach(button => {
  button.onclick = () => page(button.dataset.page);
});

$$("[data-open]").forEach(button => {
  button.onclick = () => page(button.dataset.open);
});

// =====================================
// ANNOUNCEMENTS
// =====================================

async function loadHome() {
  try {
    const { data, error } = await db
      .from("announcements")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) throw error;

    $("#announcements").innerHTML =
      data.map(item => `
        <div class="row">
          <div class="info">
            <b>${esc(item.title)}</b>
            <small>${esc(item.content)}</small>
          </div>
        </div>
      `).join("") ||
      '<p class="muted">لا توجد إعلانات حالياً.</p>';

  } catch (error) {
    toast(error.message);
  }
}

// =====================================
// MATERIALS
// =====================================

async function loadMaterials() {
  try {
    const { data, error } = await db
      .from("materials")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) throw error;

    $("#materials").innerHTML = data.map(item => `
      <div class="row">
        <div class="info">
          <b>${esc(item.title)}</b>
          <small>${esc(item.description || "ملزمة دراسية PDF")}</small>
        </div>

        <button data-file="${item.id}">
          فتح PDF
        </button>

        ${me.role === "admin"
          ? `<button data-delmat="${item.id}">حذف</button>`
          : ""}
      </div>
    `).join("") ||
    '<p class="muted">لا توجد ملازم منشورة حالياً.</p>';

  } catch (error) {
    toast(error.message);
  }
}

$("#materials").onclick = async event => {
  const fileId = event.target.dataset.file;

  if (fileId) {
    try {
      const { data, error } = await db
        .from("materials")
        .select("file_url")
        .eq("id", fileId)
        .single();

      if (error) throw error;

      if (!data.file_url) {
        throw new Error("رابط الملف غير متوفر");
      }

      window.open(data.file_url, "_blank");

    } catch (error) {
      toast(error.message);
    }
  }

  const deleteId = event.target.dataset.delmat;

  if (deleteId && me.role === "admin") {
    if (!confirm("هل تريد حذف الملزمة؟")) return;

    try {
      const { error } = await db
        .from("materials")
        .delete()
        .eq("id", deleteId);

      if (error) throw error;

      toast("تم حذف الملزمة");
      loadMaterials();

    } catch (error) {
      toast(error.message);
    }
  }
};

// =====================================
// EXAMS
// =====================================

async function loadExams() {
  try {
    const { data, error } = await db
      .from("exams")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) throw error;

    examList = [];

    for (const exam of data) {
      const { data: questions, error: qError } =
        await db
          .from("exam_questions")
          .select("*")
          .eq("exam_id", exam.id)
          .order("question_order");

      if (qError) throw qError;

      examList.push({
        ...exam,
        questions: questions || []
      });
    }

    $("#exams").innerHTML = examList.map(exam => `
      <div class="row">
        <div class="info">
          <b>${esc(exam.title)}</b>
          <small>${esc(exam.description || "")}</small>
        </div>

        <button data-start="${exam.id}">ابدأ</button>

        ${me.role === "admin"
          ? `<button data-delexam="${exam.id}">حذف</button>`
          : ""}
      </div>
    `).join("") ||
    '<p class="muted">لا توجد امتحانات منشورة حالياً.</p>';

  } catch (error) {
    toast(error.message);
  }
}

$("#exams").onclick = async event => {
  const id = event.target.dataset.start;

  if (id) {
    activeExam = examList.find(x => x.id === id);

    if (!activeExam || !activeExam.questions.length) {
      toast("لا توجد أسئلة لهذا الامتحان");
      return;
    }

    answers = {};
    showQ(0);
  }

  const deleteId = event.target.dataset.delexam;

  if (deleteId && me.role === "admin") {
    if (!confirm("حذف الامتحان؟")) return;

    try {
      const { error } = await db
        .from("exams")
        .delete()
        .eq("id", deleteId);

      if (error) throw error;

      toast("تم حذف الامتحان");
      loadExams();

    } catch (error) {
      toast(error.message);
    }
  }
};

function showQ(index) {
  const question = activeExam.questions[index];

  $("#quiz").classList.remove("hide");

  $("#quiz").innerHTML = `
    <p class="muted">
      السؤال ${index + 1} من ${activeExam.questions.length}
    </p>

    <h3>${esc(question.question)}</h3>

    ${(question.options || []).map((option, i) => `
      <button
        class="answer ${answers[index] === i ? "chosen" : ""}"
        data-answer="${i}">
        ${esc(option)}
      </button>
    `).join("")}

    <button class="primary" id="nextQuestion">
      ${index === activeExam.questions.length - 1
        ? "إنهاء"
        : "التالي"}
    </button>
  `;

  $$("[data-answer]").forEach(button => {
    button.onclick = () => {
      answers[index] = Number(button.dataset.answer);
      showQ(index);
    };
  });

  $("#nextQuestion").onclick = () => {
    if (answers[index] === undefined) {
      toast("اختر إجابة أولاً");
      return;
    }

    if (index < activeExam.questions.length - 1) {
      showQ(index + 1);
    } else {
      $("#quiz").innerHTML = `
        <h3>تم استلام إجاباتك</h3>
        <p class="muted">
          سيتم إظهار نتيجتك بعد إعداد التصحيح الآمن للامتحانات.
        </p>
        <button class="primary" id="closeQuiz">إغلاق</button>
      `;

      $("#closeQuiz").onclick = () => {
        $("#quiz").classList.add("hide");
      };
    }
  };
}

// =====================================
// PROFILE
// =====================================

async function fillProfile() {
  const form = $("#profileForm");

  form.elements.name.value = me.full_name || "";
  form.elements.college.value = me.college || "";
  form.elements.department.value = me.department || "";
  form.elements.stage.value = me.stage || "";

  if (me.university_id) {
    const { data } = await db
      .from("universities")
      .select("name")
      .eq("id", me.university_id)
      .maybeSingle();

    form.elements.university.value = data?.name || "";
  }
}

$("#profileForm").onsubmit = async event => {
  event.preventDefault();

  const form = new FormData(event.target);

  try {
    const universityName = form.get("university").trim();

    let universityId = null;

    if (universityName) {
      const { data, error } = await db
        .from("universities")
        .select("id")
        .eq("name", universityName)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error("الجامعة غير موجودة في قائمة الجامعات");
      }

      universityId = data.id;
    }

    const updates = {
      full_name: form.get("name"),
      university_id: universityId,
      college: form.get("college"),
      department: form.get("department"),
      stage: form.get("stage")
    };

    const { error } = await db
      .from("profiles")
      .update(updates)
      .eq("id", me.id);

    if (error) throw error;

    me = { ...me, ...updates };

    $("#hello").textContent = "أهلاً، " + me.full_name;

    toast("تم حفظ البيانات");

  } catch (error) {
    toast(error.message);
  }
};

// =====================================
// ADMIN CHECK
// =====================================

function isAdmin() {
  if (me?.role !== "admin") {
    toast("ليس لديك صلاحية الإدارة");
    return false;
  }

  return true;
}

// =====================================
// ADMIN STATISTICS
// =====================================

async function loadStats() {
  if (!isAdmin()) return;

  try {
    const tables = [
      ["profiles", "الطلاب"],
      ["materials", "الملازم"],
      ["exams", "الامتحانات"]
    ];

    const results = [];

    for (const [table, title] of tables) {
      const { count, error } = await db
        .from(table)
        .select("*", {
          count: "exact",
          head: true
        });

      if (error) throw error;

      results.push([title, count || 0]);
    }

    $("#stats").innerHTML = results.map(item => `
      <div class="panel">
        <b>${item[1]}</b>
        <small>${item[0]}</small>
      </div>
    `).join("");

  } catch (error) {
    toast(error.message);
  }
}

// =====================================
// ADMIN - ADD MATERIAL
// =====================================

$("#materialForm").onsubmit = async event => {
  event.preventDefault();

  if (!isAdmin()) return;

  const form = new FormData(event.target);
  const file = form.get("pdf");

  try {
    if (!file || !file.size) {
      throw new Error("اختر ملف PDF");
    }

    if (file.type !== "application/pdf") {
      throw new Error("الملف يجب أن يكون PDF");
    }

    const universityName = form.get("university").trim();

    let universityId = null;

    if (universityName) {
      const { data, error } = await db
        .from("universities")
        .select("id")
        .eq("name", universityName)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error("الجامعة غير موجودة في قاعدة البيانات");
      }

      universityId = data.id;
    }

    const path = `${me.id}/${crypto.randomUUID()}.pdf`;

    const { error: uploadError } = await db.storage
      .from("materials")
      .upload(path, file, {
        contentType: "application/pdf"
      });

    if (uploadError) throw uploadError;

    const { data: urlData } = db.storage
      .from("materials")
      .getPublicUrl(path);

    const { error } = await db
      .from("materials")
      .insert({
        title: form.get("title"),
        description: form.get("description"),
        university_id: universityId,
        college: form.get("college"),
        department: form.get("department"),
        file_url: urlData.publicUrl,
        uploader_id: me.id,
        published: true
      });

    if (error) throw error;

    event.target.reset();

    toast("تم نشر الملزمة بنجاح");

    loadMaterials();
    loadStats();

  } catch (error) {
    toast(error.message);
  }
};

// =====================================
// ADMIN - ADD EXAM
// =====================================

$("#examForm").onsubmit = async event => {
  event.preventDefault();

  if (!isAdmin()) return;

  const form = new FormData(event.target);

  try {
    const questions = JSON.parse(form.get("questions"));

    if (!Array.isArray(questions) || !questions.length) {
      throw new Error("صيغة الأسئلة غير صحيحة");
    }

    for (const question of questions) {
      if (
        !question.question ||
        !Array.isArray(question.options) ||
        !Number.isInteger(question.correct) ||
        question.correct < 0 ||
        question.correct >= question.options.length
      ) {
        throw new Error("تحقق من السؤال والخيارات والإجابة الصحيحة");
      }
    }

    const { data: exam, error } = await db
      .from("exams")
      .insert({
        title: form.get("title"),
        description: form.get("description"),
        published: true
      })
      .select()
      .single();

    if (error) throw error;

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];

      const { data: savedQuestion, error: questionError } =
        await db
          .from("exam_questions")
          .insert({
            exam_id: exam.id,
            question: q.question,
            options: q.options,
            question_order: i + 1
          })
          .select()
          .single();

      if (questionError) throw questionError;

      const { error: keyError } = await db
        .from("exam_answer_keys")
        .insert({
          question_id: savedQuestion.id,
          correct_option: q.correct
        });

      if (keyError) throw keyError;
    }

    event.target.reset();

    toast("تم نشر الامتحان بنجاح");

    loadExams();
    loadStats();

  } catch (error) {
    toast(error.message || "تأكد من صيغة الأسئلة");
  }
};

// =====================================
// ADMIN - ANNOUNCEMENTS
// =====================================

$("#announcementForm").onsubmit = async event => {
  event.preventDefault();

  if (!isAdmin()) return;

  const form = new FormData(event.target);

  try {
    const { error } = await db
      .from("announcements")
      .insert({
        title: form.get("title"),
        content: form.get("body"),
        published: true
      });

    if (error) throw error;

    event.target.reset();

    toast("تم نشر الإعلان");

    loadHome();

  } catch (error) {
    toast(error.message);
  }
};

// =====================================
// END STUDY HUB
// =====================================
