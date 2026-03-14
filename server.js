 const express = require("express");
const bodyParser = require("body-parser");
const session = require("express-session");
const multer = require("multer");
const db = require("./db");

const app = express();

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));

app.use(session({
  secret: "secret",
  resave: false,
  saveUninitialized: true
}));

// ================= FILE UPLOAD =================

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "public/uploads"),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});

const upload = multer({ storage });

// ================= LOGIN CHECK =================

function checkLogin(req,res,next){
  if(!req.session.user) return res.redirect("/");
  next();
}

// ================= LOGIN PAGE =================

app.get("/", (req,res)=>{
  res.sendFile(__dirname + "/views/login.html");
});

// ================= REGISTER PAGE =================

app.get("/register",(req,res)=>{
  res.sendFile(__dirname + "/views/register.html");
});

// ================= REGISTER LOGIC =================

app.post("/register",(req,res)=>{
  const {name,username,password} = req.body;

  db.query("SELECT * FROM users WHERE username=?",[username],(err,result)=>{
    if(result.length){
      return res.send("❌ Username already exists");
    }

    db.query(
      "INSERT INTO users (name,username,password,role) VALUES (?,?,?,'EMP')",
      [name,username,password],
      ()=> res.redirect("/")
    );
  });
});

// ================= LOGIN LOGIC =================

app.post("/login",(req,res)=>{
  const {username,password} = req.body;

  db.query(
    "SELECT * FROM users WHERE username=? AND password=?",
    [username,password],
    (err,result)=>{
      if(result.length){
        req.session.user = result[0];
        res.redirect("/dashboard");
      } else res.send("Invalid Login");
    }
  );
});

// ================= APPLY =================

app.get("/apply", checkLogin, (req,res)=>{
  res.sendFile(__dirname + "/views/apply.html");
});

app.post("/apply", checkLogin, upload.single("document"), (req,res)=>{

  const empName = req.session.user.name;
  const {from,to,reason} = req.body;
  const document = req.file ? req.file.filename : null;

  db.query(
    "INSERT INTO leaves (emp_name, from_date, to_date, reason, document, status) VALUES (?,?,?,?,?,?)",
    [empName, from, to, reason, document, "Pending at AE"],
    ()=> res.redirect("/dashboard")
  );
});

// ================= DASHBOARD =================

app.get("/dashboard", checkLogin, (req,res)=>{

  const user = req.session.user;
  const filter = req.query.filter || "ALL";

  db.query("SELECT * FROM leaves ORDER BY id DESC",(err,rows)=>{

    let filtered = rows;

    if(filter !== "ALL"){
      filtered = rows.filter(l => {
        if(filter==="PENDING") return l.status.includes("Pending");
        if(filter==="APPROVED") return l.status.includes("Approved");
        if(filter==="REJECTED") return l.status.includes("Rejected");
      });
    }

    let html = `
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">

    <style>
      body {
        background: linear-gradient(135deg, #1d2671, #c33764);
        min-height: 100vh;
        color: #333;
      }

      .container {
        background: rgba(255,255,255,0.95);
        padding: 25px;
        border-radius: 15px;
        margin-top: 30px;
      }

      .card-hover:hover {
        transform: translateY(-3px);
        transition: 0.2s ease;
      }
    </style>

    <div class="container">

    <div class="d-flex justify-content-between align-items-center mb-3">
      <h3>${user.role} Dashboard</h3>

      <div>
        ${user.role==="EMP"
          ? `<a href="/apply" class="btn btn-primary">➕ Apply Leave</a>`
          : ""}

        <a href="/logout" class="btn btn-danger">Logout</a>
      </div>
    </div>
    `;

    // ================= EMPLOYEE VIEW =================

    if(user.role === "EMP"){

      const myLeaves = filtered.filter(l => l.emp_name === user.name);

      html += `
      <div class="btn-group mb-3">
        <a href="/dashboard?filter=ALL" class="btn btn-secondary">All</a>
        <a href="/dashboard?filter=PENDING" class="btn btn-warning">Pending</a>
        <a href="/dashboard?filter=APPROVED" class="btn btn-success">Approved</a>
        <a href="/dashboard?filter=REJECTED" class="btn btn-danger">Rejected</a>
      </div>

      <div class="row">
      `;

      myLeaves.forEach(l=>{

        let badge="warning";
        if(l.status.includes("Approved")) badge="success";
        if(l.status.includes("Rejected")) badge="danger";

        html += `
        <div class="col-md-6 mb-3">
          <div class="card shadow-sm card-hover">
            <div class="card-body">

              <h5>${l.emp_name}</h5>

              <p>
                📅 ${l.from_date} → ${l.to_date}<br>
                📝 ${l.reason}
              </p>

              <span class="badge bg-${badge}">${l.status}</span>

              <div class="text-muted mt-2">
                AE → EE → SE
              </div>

              <hr>

              ${l.document
                ? `<a class="btn btn-sm btn-info" href="/uploads/${l.document}" target="_blank">📄 View PDF</a>`
                : "No Document"}

            </div>
          </div>
        </div>
        `;
      });

      html += `</div>`;
    }

    // ================= OFFICER VIEW =================

    else{

      html += `<div class="row">`;

      filtered.forEach(l=>{

        let badge="warning";
        if(l.status.includes("Approved")) badge="success";
        if(l.status.includes("Rejected")) badge="danger";

        html += `
        <div class="col-md-6 mb-3">
          <div class="card shadow-sm card-hover">
            <div class="card-body">

              <h5>${l.emp_name}</h5>

              <p>
                📅 ${l.from_date} → ${l.to_date}<br>
                📝 ${l.reason}
              </p>

              <span class="badge bg-${badge}">${l.status}</span>

              <div class="text-muted mt-2">
                AE → EE → SE
              </div>

              <hr>

              ${l.document
                ? `<a class="btn btn-sm btn-info" href="/uploads/${l.document}" target="_blank">📄 View PDF</a>`
                : "No Document"}

              <br><br>

              ${showActions(user.role, l)}

            </div>
          </div>
        </div>
        `;
      });

      html += `</div>`;
    }

    html += `</div>`;
    res.send(html);
  });
});

// ================= ACTION LOGIC =================

function showActions(role, l){

  if(role === "AE" && l.status === "Pending at AE"){
    return actionButtons(l.id);
  }

  if(role === "EE" && l.status === "Pending at EE"){
    return actionButtons(l.id);
  }

  if(role === "SE" && l.status === "Pending at SE"){
    return actionButtons(l.id);
  }

  return "";
}

function actionButtons(id){
  return `
    <a class="btn btn-sm btn-success"
       onclick="return confirm('Approve this leave?')"
       href="/approve/${id}">Approve</a>

    <a class="btn btn-sm btn-danger"
       onclick="return confirm('Reject this leave?')"
       href="/reject/${id}">Reject</a>
  `;
}

// ================= APPROVE =================

app.get("/approve/:id", checkLogin, (req,res)=>{
  const role = req.session.user.role;

  let nextStatus="";
  if(role==="AE") nextStatus="Pending at EE";
  if(role==="EE") nextStatus="Pending at SE";
  if(role==="SE") nextStatus="Approved";

  db.query(
    "UPDATE leaves SET status=? WHERE id=?",
    [nextStatus, req.params.id],
    ()=> res.redirect("/dashboard")
  );
});

// ================= REJECT =================

app.get("/reject/:id", checkLogin, (req,res)=>{
  const role = req.session.user.role;

  db.query(
    "UPDATE leaves SET status=? WHERE id=?",
    [`Rejected by ${role}`, req.params.id],
    ()=> res.redirect("/dashboard")
  );
});

// ================= LOGOUT =================

app.get("/logout",(req,res)=>{
  req.session.destroy();
  res.redirect("/");
});

// ================= SERVER =================

app.listen(3000,()=>{
  console.log("Server running on http://localhost:3000");
});
