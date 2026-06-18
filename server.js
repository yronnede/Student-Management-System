const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "src")));

// Session storage (in production, use a proper session store)
const sessions = {};

// Data file paths
const dataFile = path.join(__dirname, "data", "students.json");
const usersFile = path.join(__dirname, "data", "users.json");
const attendanceFile = path.join(__dirname, "data", "attendance.json");
const coursesFile = path.join(__dirname, "data", "courses.json");

// Helper: Read users from file
function readUsers() {
  try {
    if (!fs.existsSync(usersFile)) {
      fs.mkdirSync(path.dirname(usersFile), { recursive: true });
      fs.writeFileSync(usersFile, JSON.stringify([], null, 2));
    }
    const data = fs.readFileSync(usersFile, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

// Helper: Write users to file
function writeUsers(users) {
  fs.mkdirSync(path.dirname(usersFile), { recursive: true });
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
}

// Helper: Hash password
function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

// Helper: Generate session token
function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

// Middleware: Check authentication
function requireAuth(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token || !sessions[token]) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.user = sessions[token];
  next();
}

// Helper: Read courses
function readCourses() {
  try {
    if (!fs.existsSync(coursesFile)) {
      fs.mkdirSync(path.dirname(coursesFile), { recursive: true });
      fs.writeFileSync(coursesFile, JSON.stringify([], null, 2));
    }
    const data = fs.readFileSync(coursesFile, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

// Helper: Read attendance
function readAttendance() {
  try {
    if (!fs.existsSync(attendanceFile)) {
      return {};
    }
    const data = fs.readFileSync(attendanceFile, "utf-8");
    return JSON.parse(data);
  } catch {
    return {};
  }
}

// Helper: Read students from file

function readStudents() {
  try {
    if (!fs.existsSync(dataFile)) {
      fs.mkdirSync(path.dirname(dataFile), { recursive: true });
      fs.writeFileSync(dataFile, JSON.stringify([], null, 2));
    }
    const data = fs.readFileSync(dataFile, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

// Helper: Write students to file
function writeStudents(students) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify(students, null, 2));
}

// Helper: Generate unique ID
function generateId() {
  return "STU" + Date.now().toString().slice(-8);
}

/* ============ AUTHENTICATION ENDPOINTS ============ */

// POST login
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password required" });
  }

  const users = readUsers();
  const user = users.find((u) => u.username === username);

  if (!user || user.password !== hashPassword(password)) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = generateToken();
  sessions[token] = {
    id: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName,
    email: user.email,
  };

  res.json({ token, user: sessions[token] });
});

// POST logout
app.post("/api/auth/logout", (req, res) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (token) delete sessions[token];
  res.json({ success: true });
});

// GET current user
app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json(req.user);
});

// POST register (admin only - for demo we'll allow it)
app.post("/api/auth/register", (req, res) => {
  const { username, password, fullName, email, role } = req.body;
  
  if (!username || !password || !fullName || !email || !role) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const users = readUsers();
  if (users.find((u) => u.username === username)) {
    return res.status(400).json({ error: "Username already exists" });
  }

  const newUser = {
    id: "USR" + Date.now().toString().slice(-8),
    username,
    password: hashPassword(password),
    fullName,
    email,
    role,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  writeUsers(users);
  res.status(201).json({ id: newUser.id, username, fullName, email, role });
});

/* ============ STUDENT ENDPOINTS ============ */

// GET all students (with filters & role-based access)
app.get("/api/students", requireAuth, (req, res) => {
  const { search, course, year, status } = req.query;
  let students = readStudents();

  if (req.user.role === "student") {
    students = students.filter((s) => s.id === req.user.username);
  } else if (req.user.role === "teacher") {
    students = students.filter((s) => s.teacherId === req.user.username);
  }

  if (search) {
    const q = search.toLowerCase();
    students = students.filter(
      (s) =>
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.id.includes(q)
    );
  }
  if (course) students = students.filter((s) => s.course === course);
  if (year) students = students.filter((s) => s.year === year);
  if (status) students = students.filter((s) => s.status === status);

  res.json(students);
});

// GET stats (dashboard with role-based data)
app.get("/api/stats", requireAuth, (req, res) => {
  let students = readStudents();

  if (req.user.role === "student") {
    students = students.filter((s) => s.id === req.user.username);
  } else if (req.user.role === "teacher") {
    students = students.filter((s) => s.teacherId === req.user.username);
  }

  const statuses = { Active: 0, Inactive: 0, Graduated: 0 };
  let totalGpa = 0;
  const courseCounts = {};

  students.forEach((s) => {
    statuses[s.status] = (statuses[s.status] || 0) + 1;
    totalGpa += parseFloat(s.gpa) || 0;
    courseCounts[s.course] = (courseCounts[s.course] || 0) + 1;
  });

  res.json({
    total: students.length,
    active: statuses.Active,
    inactive: statuses.Inactive,
    graduated: statuses.Graduated,
    avgGpa: students.length > 0 ? (totalGpa / students.length).toFixed(2) : "0.00",
    courseCounts,
  });
});

// POST new student (admin & teacher only)
app.post("/api/students", requireAuth, (req, res) => {
  if (req.user.role !== "admin" && req.user.role !== "teacher") {
    return res.status(403).json({ error: "Forbidden" });
  }

  const students = readStudents();
  const newStudent = {
    id: generateId(),
    ...req.body,
    teacherId: req.user.role === "teacher" ? req.user.username : req.body.teacherId,
  };
  students.push(newStudent);
  writeStudents(students);
  res.status(201).json(newStudent);
});

// PUT update student
app.put("/api/students/:id", requireAuth, (req, res) => {
  let students = readStudents();
  const idx = students.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Student not found" });

  const student = students[idx];
  if (req.user.role !== "admin" && student.teacherId !== req.user.username && student.id !== req.user.username) {
    return res.status(403).json({ error: "Forbidden" });
  }

  students[idx] = { ...students[idx], ...req.body, id: req.params.id };
  writeStudents(students);
  res.json(students[idx]);
});

// DELETE student (admin only)
app.delete("/api/students/:id", requireAuth, (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Forbidden" });
  }

  let students = readStudents();
  const idx = students.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Student not found" });

  students.splice(idx, 1);
  writeStudents(students);
  res.json({ success: true });
});

/* ============ ATTENDANCE ENDPOINTS ============ */

// GET attendance
app.get("/api/attendance/:studentId", requireAuth, (req, res) => {
  const attendance = readAttendance();
  const studentAttendance = attendance[req.params.studentId] || [];
  res.json(studentAttendance);
});

// POST attendance mark (teacher & admin)
app.post("/api/attendance/:studentId", requireAuth, (req, res) => {
  if (req.user.role !== "teacher" && req.user.role !== "admin") {
    return res.status(403).json({ error: "Forbidden" });
  }

  const { date, status } = req.body;
  const attendance = readAttendance();
  if (!attendance[req.params.studentId]) {
    attendance[req.params.studentId] = [];
  }

  attendance[req.params.studentId].push({ date, status, markedBy: req.user.username });
  fs.mkdirSync(path.dirname(attendanceFile), { recursive: true });
  fs.writeFileSync(attendanceFile, JSON.stringify(attendance, null, 2));

  res.status(201).json({ date, status });
});

/* ============ USERS ENDPOINTS (ADMIN ONLY) ============ */

// GET all users (admin only)
app.get("/api/users", requireAuth, (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Forbidden" });
  }

  const users = readUsers();
  res.json(
    users.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
    }))
  );
});

// DELETE user (admin only)
app.delete("/api/users/:id", requireAuth, (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Forbidden" });
  }

  let users = readUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "User not found" });

  users.splice(idx, 1);
  writeUsers(users);
  res.json({ success: true });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
