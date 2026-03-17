// Firebase imports
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyBm-z3hpxg5rciZ3JGLOCqlpBOs8IlmAyE",
  authDomain: "todo-timer-df95d.firebaseapp.com",
  projectId: "todo-timer-df95d",
  storageBucket: "todo-timer-df95d.appspot.com",
  messagingSenderId: "751788670704",
  appId: "1:751788670704:web:188701fc15172ad20e0c35"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const tasksRef = collection(db, "tasks");
const tasksQuery = query(tasksRef, orderBy("createdAt", "asc")); // oldest first

// DOM Elements
const addBtn = document.getElementById("addTask");
const taskList = document.getElementById("taskList");
const taskNameInput = document.getElementById("taskName");
const taskTypeSelect = document.getElementById("taskType");

// Dashboard elements
const overdueCard = document.querySelector(".card.overdue .card-number");
const attentionCard = document.querySelector(".card.attention .card-number");
const newCard = document.querySelector(".card.new .card-number");

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./service-worker.js')
    .then(() => console.log('Service Worker registered'))
    .catch(err => console.error('SW registration failed:', err));
}

// Request notification permission
if ('Notification' in window) {
  Notification.requestPermission().then(permission => {
    if (permission !== 'granted') console.log('Notifications disabled');
  });
}

// Add Task
addBtn.onclick = async () => {
  const name = taskNameInput.value.trim();
  const type = taskTypeSelect.value;
  if (!name) return alert("Enter a task name");

  await addDoc(tasksRef, {
    name,
    type,
    createdAt: Date.now(),
    notifiedAttention: false,
    notifiedOverdue: false
  });

  taskNameInput.value = "";
};

// Helper functions
function fmtTimer(diffMs, type) {
  if (type === "Certificat") {
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return `${days}d`;
  }
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  return `${hours}h`;
}

function applyAgingColors(taskDiv, data, diffMs) {
  const hours = Math.floor(diffMs / (1000*60*60));
  taskDiv.classList.remove("yellow", "red", "purple");

  // Bébé tasks
  const bebeKeywords = ["Bébé", "bébé"];
  const isBebe = bebeKeywords.some(k => data.type.includes(k));

  if (isBebe && hours >= 48) taskDiv.classList.add("purple");
  else if (!isBebe && hours >= 48) taskDiv.classList.add("red");
  else if (!isBebe && hours >= 24) taskDiv.classList.add("yellow");
}

function notifyTask(taskName, type) {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  new Notification(`${type} Task`, {
    body: taskName,
    icon: './icon.png'
  });
}

// Render a single task
function renderTask(docSnapshot) {
  const data = docSnapshot.data();
  const now = Date.now();
  const diffMs = now - data.createdAt;

  const taskDiv = document.createElement("div");
  taskDiv.className = "task";
  taskDiv.dataset.id = docSnapshot.id;
  taskDiv.dataset.createdAt = String(data.createdAt);
  taskDiv.dataset.type = data.type;

  const timerText = fmtTimer(diffMs, data.type);

  const info = document.createElement("div");
  info.className = "task-info";
  info.innerHTML = `<strong>${data.name}</strong> — <span class="task-timer">${timerText}</span>`;

  // Select dropdown
  const typeSelect = document.createElement("select");
  const options = [
    "Acouplement","To Sereniter","From Sereniter","To Sereniter Bébé",
    "From Sereniter Bébé","To Water Bébé","To Énergie","XP",
    "Certificat","Problem"
  ];
  options.forEach(opt => {
    const option = document.createElement("option");
    option.value = opt;
    option.textContent = opt;
    if (opt === data.type) option.selected = true;
    typeSelect.appendChild(option);
  });

  typeSelect.onchange = async () => {
    await updateDoc(doc(tasksRef, docSnapshot.id), {
      type: typeSelect.value,
      createdAt: Date.now(),
      notifiedAttention: false,
      notifiedOverdue: false
    });
  };

  // Delete button
  const delBtn = document.createElement("button");
  delBtn.textContent = "Delete";
  delBtn.onclick = async () => {
    await deleteDoc(doc(tasksRef, docSnapshot.id));
  };

  taskDiv.appendChild(info);
  taskDiv.appendChild(typeSelect);
  taskDiv.appendChild(delBtn);

  // Apply colors
  applyAgingColors(taskDiv, data, diffMs);

  taskList.appendChild(taskDiv);

  // Notifications
  const hours = Math.floor(diffMs / (1000*60*60));
  if (!data.notifiedAttention && hours >= 24 && hours < 48 && !data.type.includes("Bébé")) {
    notifyTask(data.name, "Attention");
    updateDoc(doc(tasksRef, docSnapshot.id), { notifiedAttention: true });
  }

  if (!data.notifiedOverdue && hours >= 48 && !data.type.includes("Bébé")) {
    notifyTask(data.name, "Overdue");
    updateDoc(doc(tasksRef, docSnapshot.id), { notifiedOverdue: true });
  }
}

// Real-time listener
onSnapshot(tasksQuery, (snapshot) => {
  taskList.innerHTML = "";

  // Dashboard counters
  let overdue = 0, attention = 0, newTasks = 0;

  snapshot.forEach(docSnapshot => {
    const data = docSnapshot.data();
    const diffHours = (Date.now() - data.createdAt)/(1000*60*60);
    const isBebe = data.type.includes("Bébé");

    if (diffHours >= 48 && !isBebe) overdue++;
    else if (diffHours >= 24 && !isBebe) attention++;
    else newTasks++;

    renderTask(docSnapshot);
  });

  overdueCard.textContent = overdue;
  attentionCard.textContent = attention;
  newCard.textContent = newTasks;
});

// Update timers every minute locally
setInterval(() => {
  const nodes = taskList.querySelectorAll(".task");
  const now = Date.now();

  nodes.forEach(taskDiv => {
    const createdAt = Number(taskDiv.dataset.createdAt);
    const type = taskDiv.dataset.type;
    const diffMs = now - createdAt;

    const span = taskDiv.querySelector(".task-timer");
    if (span) span.textContent = fmtTimer(diffMs, type);

    applyAgingColors(taskDiv, { type }, diffMs);
  });
}, 60000);