const SUPABASE_URL = "https://eaiaemcxoigiatsfstst.supabase.co";
const SUPABASE_KEY = "sb_publishable_Kjgk3DD4jAEjzYcaIHhC5g_hqjX2ILJ";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let me = null;
let authMode = "login";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

function toast(message) {
  const el = $("#toast");
  if (!el) {
    alert(message);
    return;
  }
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2500);
}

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
  b.onclick = () => setMode(b.dataset.auth)
);

$("#authForm").onsubmit = async e => {
  e.preventDefault();

  const form = new FormData(e.target);
  const email = form.get("email");
  const password = form.get("password");
  const name = form.get("name");

  try {
    let result;

    if (authMode === "register") {
      result = await db.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name
          }
        }
      });

      if (result.error) throw result.error;

      toast("تم إنشاء الحساب. تحقق من بريدك الإلكتروني إذا طُلب منك ذلك.");
    } else {
      result = await db.auth.signInWithPassword({
        email,
        password
      });

      if (result.error) throw result.error;

      toast("تم تسجيل الدخول بنجاح");
    }

    await start();

  } catch (error) {
    toast(error.message);
  }
};

async function start() {
  const { data, error } = await db.auth.getUser();

  if (error || !data.user) return;

  const user = data.user;

  const { data: profile, error: profileError } =
    await db.from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

  if (profileError) {
    toast(profileError.message);
    return;
  }

  me = profile || {
    id: user.id,
    full_name: user.user_metadata?.full_name || user.email,
    role: "student"
  };

  $("#auth").classList.add("hide");
  $("#app").classList.remove("hide");
  $("#logout").classList.remove("hide");

  $("#hello").textContent = "أهلاً، " + me.full_name;

  $("#adminNav").classList.toggle(
    "hide",
    me.role !== "admin"
  );
}

$("#logout").onclick = async () => {
  await db.auth.signOut();
  location.reload();
};

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") location.reload();
});

start();
