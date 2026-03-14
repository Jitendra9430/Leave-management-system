const mysql = require("mysql2");

const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "jitu@9430",
  database: "leave_management"
});

db.connect(err => {
  if(err) throw err;
  console.log("MySQL Connected");
});

module.exports = db;