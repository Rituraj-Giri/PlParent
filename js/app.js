// This file runs on every page. It saves app data and starts only the page setup it needs.
const STORAGE_KEY = "plparent_v1";

// --- Saved data ---
function loadData() {
  try {
    return Object.assign({
      plants: [],
      tasks: [],
      journal: [],
      log: [],
      user: null,
      marketListings: [],
      marketInterests: []
    }, JSON.parse(localStorage.getItem(STORAGE_KEY)) || {});
  } catch (error) {
    return {
      plants: [],
      tasks: [],
      journal: [],
      log: [],
      user: null,
      marketListings: [],
      marketInterests: []
    };
  }
}

let state = loadData();

function $(selector) {
  return document.querySelector(selector);
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;"
  })[character]);
}

// --- Dates and care tasks ---
function dateString(date) {
  return date.getFullYear() + "-" +
    String(date.getMonth() + 1).padStart(2, "0") + "-" +
    String(date.getDate()).padStart(2, "0");
}

function today() {
  return dateString(new Date());
}

function addDays(date, count) {
  const parts = date.split("-").map(Number);
  const next = new Date(parts[0], parts[1] - 1, parts[2] + count);
  return dateString(next);
}

function dayDifference(firstDate, secondDate) {
  const toNumber = date => {
    const parts = date.split("-").map(Number);
    return Date.UTC(parts[0], parts[1] - 1, parts[2]);
  };
  return Math.round((toNumber(firstDate) - toNumber(secondDate)) / 86400000);
}

function dueText(dueDate) {
  const difference = dayDifference(dueDate, today());
  if (difference < 0) return Math.abs(difference) + " day(s) overdue";
  if (difference === 0) return "Due today";
  if (difference === 1) return "Due tomorrow";
  return "Due in " + difference + " days";
}

function plantById(id) {
  return state.plants.find(plant => plant.id === id);
}

function plantName(id) {
  const plant = plantById(id);
  return plant ? plant.name : "a removed plant";
}

function taskIcon(type) {
  return type === "water" ? "\u{1F4A7}" : "\u{1F33F}";
}

function taskVerb(type) {
  return type === "water" ? "Water" : "Fertilise";
}

function taskPast(type) {
  return type === "water" ? "Watered" : "Fertilised";
}

function addLog(text) {
  state.log.unshift(text);
  state.log = state.log.slice(0, 8);
}

function makeTask(plant, type, fromDate) {
  const gap = type === "water" ? plant.waterEvery : plant.fertEvery;
  state.tasks.push({
    id: makeId(),
    plantId: plant.id,
    type,
    due: addDays(fromDate, gap),
    done: false
  });
}

function completeTask(taskId) {
  const task = state.tasks.find(item => item.id === taskId);
  if (!task) return;

  const plant = plantById(task.plantId);
  if (!plant) return;

  task.done = true;
  task.doneOn = today();
  makeTask(plant, task.type, today());
  addLog("You " + taskPast(task.type).toLowerCase() + " " + plant.name);
  saveData();
}

function deletePlant(id) {
  state.plants = state.plants.filter(plant => plant.id !== id);
  state.tasks = state.tasks.filter(task => task.plantId !== id);
  state.journal = state.journal.filter(entry => entry.plantId !== id);
  saveData();
}

function myScore() {
  return state.tasks.filter(task => task.done).length * 10 +
    state.journal.length * 5;
}

function dueNow() {
  return state.tasks.filter(task =>
    !task.done && dayDifference(task.due, today()) <= 0
  ).length;
}

// --- Photo helper ---
// Shrink photos before saving because localStorage has limited space.
function readPhoto(file, callback) {
  const reader = new FileReader();

  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 640 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = image.width * scale;
      canvas.height = image.height * scale;
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      callback(canvas.toDataURL("image/jpeg", 0.7));
    };
    image.src = reader.result;
  };

  reader.readAsDataURL(file);
}

// --- Shared navigation ---
const PAGES = [
  ["soon.html?p=Identification", "Identify"],
  ["schedule.html", "Schedule"],
  ["record.html", "Record"],
  ["my-plants.html", "My Plants"],
  ["market.html", "Market"],
  ["ranking.html", "Ranking"],
  ["add-profile.html", "Add Profile"],
  ["profile.html", "My Profile"]
];

function renderNavigation() {
  const header = $("header");
  if (!header) return;

  const current = location.pathname.split("/").pop() + location.search;
  const links = PAGES.map(([url, name]) =>
    '<a href="' + url + '" class="' + (current === url ? "active" : "") + '">' + name + "</a>"
  ).join("");

  header.innerHTML =
    '<a class="brand" href="index.html">PLParent</a><nav>' + links + "</nav>";
}

// --- Ranking board ---
const BOARDS = {
  Global: [
    ["Mei Tanaka", 12480], ["Lucas Weber", 11920],
    ["Ana Duarte", 10755], ["Priya Nair", 9980],
    ["Omar Haddad", 9310]
  ],
  Nepal: [
    ["Sita Magar", 9630], ["Shyam Lama", 9508],
    ["Gita Tharu", 8775], ["Gautam B.K.", 8248],
    ["Hari Thapa", 8243]
  ],
  Friends: [
    ["Ram K.C.", 7603], ["Nima Sherpa", 5120],
    ["Asha Rai", 3340], ["Bikash Gurung", 2210]
  ]
};

function renderRanking(container, limit) {
  let boardName = "Nepal";

  function draw() {
    const people = BOARDS[boardName].map(([name, score]) => ({ name, score }));
    people.push({
      name: state.user ? state.user.name : "You",
      score: myScore(),
      you: true
    });
    people.sort((first, second) => second.score - first.score);

    const row = (person, index, extraClass) => {
      let avatar = escapeHtml(person.name[0]);
      if (person.you && state.user && state.user.avatar) {
        avatar = '<img src="' + state.user.avatar + '" alt="">';
      }

      return '<div class="rank ' + extraClass + '">' +
        '<span class="rank-number">' + (index + 1) + '</span>' +
        '<span class="avatar">' + avatar + '</span>' +
        '<span class="rank-name">' + escapeHtml(person.name) +
        (person.you && state.user ? " (you)" : "") + '</span>' +
        '<span class="rank-score">' + person.score + "</span></div>";
    };

    let html = '<div class="tabs">' +
      Object.keys(BOARDS).map(name =>
        '<button class="tab ' + (name === boardName ? "on" : "") +
        '" data-board="' + name + '">' + name + "</button>"
      ).join("") + "</div>";

    const yourIndex = people.findIndex(person => person.you);
    html += people.slice(0, limit).map((person, index) =>
      row(person, index, person.you ? "you" : "")
    ).join("");

    if (yourIndex >= limit) {
      html += row(people[yourIndex], yourIndex, "pin");
    }

    container.innerHTML = html;
    container.querySelectorAll("[data-board]").forEach(button => {
      button.addEventListener("click", () => {
        boardName = button.dataset.board;
        draw();
      });
    });
  }

  draw();
}

// --- Dashboard ---
function buildTicker() {
  const box = $("#ticker");
  if (!box) return;

  const news = state.log.concat([
    "Fiscus Bonsai just got through phase 1",
    "Nova is selling a phase 3 flowering plant",
    "Sagius just climbed 4 ranks"
  ]);
  const items = news.map(text => "<span>" + escapeHtml(text) + "</span>").join("");
  box.innerHTML =
    '<div class="ticker-track"><div class="ticker-group">' +
    items + "</div></div>";

  const track = box.firstElementChild;
  const group = track.firstElementChild;
  while (group.scrollWidth < box.clientWidth) {
    group.insertAdjacentHTML("beforeend", items);
  }
  track.appendChild(group.cloneNode(true));
  track.style.animationDuration =
    Math.max(15, group.scrollWidth / 60) + "s";
}

function initHome() {
  $("#due").textContent = dueNow();
  $("#score").textContent = myScore();
  renderRanking($("#ranking"), 5);

  $("#hello").innerHTML = state.user
    ? "Hi, <b>" + escapeHtml(state.user.name) + "</b>!"
    : '<a href="profile.html">Create your profile</a> to join the ranking.';

  buildTicker();
  window.addEventListener("resize", buildTicker);
}

// --- Add plant ---
function initAddPlant() {
  $("#plantForm").addEventListener("submit", event => {
    event.preventDefault();
    const form = event.target;
    const name = form.plantName.value.trim();

    if (!name) {
      $("#err").textContent = "Give your plant a name.";
      return;
    }

    const finish = photo => {
      const plant = {
        id: makeId(),
        name,
        species: form.species.value.trim(),
        location: form.place.value,
        light: form.light.value,
        waterEvery: Number(form.waterEvery.value) || 7,
        fertEvery: Number(form.fertEvery.value) || 30,
        currentStage: form.stage.value,
        notes: form.notes.value.trim(),
        photo,
        added: today()
      };

      state.plants.push(plant);
      makeTask(plant, "water", today());
      makeTask(plant, "fertilise", today());
      addLog("You added " + plant.name);
      saveData();
      location.href = "my-plants.html";
    };

    const photo = form.photo.files[0];
    photo ? readPhoto(photo, finish) : finish("");
  });
}

// --- My plants ---
function initPlants() {
  const box = $("#plants");
  if (!state.plants.length) {
    box.innerHTML =
      '<div class="empty">No plants yet. <a href="add-profile.html">Add your first plant</a></div>';
    return;
  }

  box.innerHTML = state.plants.map(plant => {
    const nextTask = type => {
      const task = state.tasks.find(item =>
        item.plantId === plant.id && item.type === type && !item.done
      );
      return task ? dueText(task.due) : "-";
    };

    const photo = plant.photo
      ? 'style="background-image:url(' + plant.photo + ')"'
      : "";

    return '<article class="plant">' +
      '<div class="plant-photo" ' + photo + '>' +
      (plant.photo ? "" : "\u{1F3F5}") + "</div>" +
      '<div class="plant-body">' +
      "<h3>" + escapeHtml(plant.name) + "</h3>" +
      "<small>" + escapeHtml(plant.species || "Species unknown") +
      " · " + escapeHtml(plant.location) + " · " + escapeHtml(plant.light) + "</small>" +
      "<p><b>Growth stage:</b> " + escapeHtml(plant.currentStage || "Not recorded") +
      "<br>\u{1F4A7} " + nextTask("water") +
      "<br>\u{1F33F} " + nextTask("fertilise") + "</p>" +
      (plant.notes ? "<p><small>" + escapeHtml(plant.notes) + "</small></p>" : "") +
      '<button class="btn small ghost" data-remove="' + plant.id + '">Remove</button>' +
      "</div></article>";
  }).join("");

  box.querySelectorAll("[data-remove]").forEach(button => {
    button.addEventListener("click", () => {
      if (confirm("Remove this plant and its records?")) {
        deletePlant(button.dataset.remove);
        initPlants();
      }
    });
  });
}

// --- Schedule ---
function initSchedule() {
  const box = $("#tasks");

  function draw() {
    const openTasks = state.tasks
      .filter(task => !task.done)
      .sort((first, second) => first.due.localeCompare(second.due));

    const upcoming = openTasks.filter(task =>
      dayDifference(task.due, today()) > 0
    ).length;
    const needsCare = openTasks.filter(task =>
      dayDifference(task.due, today()) <= 0
    ).length;
    const completed = state.tasks.filter(task => task.done).length;

    if ($("#scheduleDue")) $("#scheduleDue").textContent = needsCare;
    if ($("#scheduleUpcoming")) $("#scheduleUpcoming").textContent = upcoming;
    if ($("#scheduleCompleted")) $("#scheduleCompleted").textContent = completed;

    if (!openTasks.length) {
      box.innerHTML =
        '<div class="empty">Nothing scheduled. <a href="add-profile.html">Add a plant</a> to get started.</div>';
      return;
    }

    const groups = [
      ["Overdue", task => dayDifference(task.due, today()) < 0],
      ["Today", task => dayDifference(task.due, today()) === 0],
      ["Coming up", task => dayDifference(task.due, today()) > 0]
    ];

    box.innerHTML = groups.map(([title, filter]) => {
      const tasks = openTasks.filter(filter);
      if (!tasks.length) return "";

      const rows = tasks.map(task =>
        '<div class="task ' + (title === "Overdue" ? "overdue" : "") + '">' +
        '<span class="task-icon">' + taskIcon(task.type) + '</span>' +
        '<div class="task-copy"><b>' + taskVerb(task.type) + " " +
        escapeHtml(plantName(task.plantId)) + "</b>" +
        "<small>" + dueText(task.due) + " · " + task.due + "</small></div>" +
        '<button class="btn small" data-done="' + task.id + '">Done</button></div>'
      ).join("");

      return '<section class="group"><h2>' + title + "</h2>" + rows + "</section>";
    }).join("");

    box.querySelectorAll("[data-done]").forEach(button => {
      button.addEventListener("click", () => {
        completeTask(button.dataset.done);
        draw();
      });
    });
  }

  draw();
}

// --- Growth record ---
function initRecord() {
  const plantSelect = $("#plantSel");
  plantSelect.innerHTML = state.plants.length
    ? state.plants.map(plant =>
        '<option value="' + plant.id + '">' + escapeHtml(plant.name) + "</option>"
      ).join("")
    : '<option value="">Add a plant first</option>';

  function draw() {
    const notes = state.journal.slice().reverse();
    $("#journal").innerHTML = notes.length
      ? notes.map(entry =>
          "<div class=\"entry\"><b>" + escapeHtml(plantName(entry.plantId)) + "</b>" +
          "<small> · " + entry.date +
          (entry.height ? " · " + escapeHtml(entry.height) + " cm" : "") +
          "</small><p>" + escapeHtml(entry.note) + "</p>" +
          (entry.photo ? '<img src="' + entry.photo + '" alt="Growth photo">' : "") +
          "</div>"
        ).join("")
      : '<div class="empty">No growth notes yet.</div>';

    const completed = state.tasks
      .filter(task => task.done)
      .sort((first, second) => second.doneOn.localeCompare(first.doneOn));

    $("#history").innerHTML = completed.length
      ? completed.map(task =>
          '<div class="task"><span class="task-icon">' + taskIcon(task.type) + "</span>" +
          '<div class="task-copy"><b>' + taskPast(task.type) + " " +
          escapeHtml(plantName(task.plantId)) + "</b>" +
          "<small>" + task.doneOn + "</small></div></div>"
        ).join("")
      : '<div class="empty">Completed care shows up here.</div>';
  }

  $("#growthForm").addEventListener("submit", event => {
    event.preventDefault();
    const form = event.target;

    if (!form.plant.value || !form.note.value.trim()) {
      $("#err").textContent = "Pick a plant and write a note.";
      return;
    }

    const finish = photo => {
      state.journal.push({
        id: makeId(),
        plantId: form.plant.value,
        date: today(),
        note: form.note.value.trim(),
        height: form.height.value,
        photo
      });
      addLog("You posted a growth update");
      saveData();
      form.reset();
      $("#err").textContent = "";
      draw();
    };

    const photo = form.photo.files[0];
    photo ? readPhoto(photo, finish) : finish("");
  });

  draw();
}

// --- Profile ---
function initProfile() {
  const form = $("#profileForm");

  function draw() {
    const user = state.user;
    $("#profileCard").innerHTML = user
      ? '<div class="profile-head">' +
        '<div class="profile-avatar">' +
        (user.avatar
          ? '<img src="' + user.avatar + '" alt="">'
          : escapeHtml(user.name[0])) +
        "</div><div><h2>" + escapeHtml(user.name) + "</h2>" +
        "<small>" + escapeHtml(user.country) + "</small></div></div>" +
        "<p>" + escapeHtml(user.about || "No bio yet.") + "</p>" +
        '<p class="sub" style="margin-top:12px">' +
        state.plants.length + " plant(s) · " + myScore() + " points</p>"
      : '<div class="empty">No profile yet. Fill in the form to create one.</div>';

    $("#saveBtn").textContent = user ? "Update profile" : "Create profile";
  }

  if (state.user) {
    form.fullName.value = state.user.name;
    form.country.value = state.user.country;
    form.about.value = state.user.about || "";
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const name = form.fullName.value.trim();

    if (!name) {
      $("#err").textContent = "Please enter your name.";
      return;
    }

    const finish = avatar => {
      state.user = {
        name,
        country: form.country.value,
        about: form.about.value.trim(),
        avatar
      };
      saveData();
      $("#err").textContent = "";
      draw();
    };

    const photo = form.avatar.files[0];
    photo
      ? readPhoto(photo, finish)
      : finish(state.user ? state.user.avatar : "");
  });

  draw();
}

// --- Market ---
const GROWTH_STAGES = [
  "Seed & Germination",
  "Seedling",
  "Vegetative",
  "Budding",
  "Flowering",
  "Fruiting & Ripening"
];

const SAMPLE_LISTINGS = [
  {
    id: "sample-1",
    name: "Golden Pothos",
    species: "Epipremnum aureum",
    stage: "Vegetative",
    price: 450,
    description: "Healthy trailing plant with several established leaves.",
    seller: "Community grower",
    location: "Kathmandu",
    photo: "",
    sample: true
  },
  {
    id: "sample-2",
    name: "Peace Lily",
    species: "Spathiphyllum",
    stage: "Flowering",
    price: 850,
    description: "Well-established plant with fresh blooms.",
    seller: "Community grower",
    location: "Lalitpur",
    photo: "",
    sample: true
  },
  {
    id: "sample-3",
    name: "Tomato Seedling",
    species: "Solanum lycopersicum",
    stage: "Seedling",
    price: 120,
    description: "Young seedling ready for transplanting.",
    seller: "Community grower",
    location: "Bhaktapur",
    photo: "",
    sample: true
  }
];

function initMarket() {
  const search = $("#marketSearch");
  const stageFilter = $("#marketStageFilter");
  const browse = $("#marketBrowse");
  const mine = $("#myListings");
  const plantSelect = $("#marketPlant");
  const tabButtons = document.querySelectorAll("[data-market-tab]");
  const panels = document.querySelectorAll("[data-market-panel]");

  function allListings() {
    return SAMPLE_LISTINGS.concat(state.marketListings.slice().reverse());
  }

  function formatPrice(price) {
    return "NPR " + Number(price).toLocaleString("en-IN");
  }

  function drawBrowse() {
    const query = search.value.trim().toLowerCase();
    const selectedStage = stageFilter.value;
    const listings = allListings().filter(listing =>
      listing.status !== "sold" &&
      (!selectedStage || listing.stage === selectedStage) &&
      (!query ||
        [listing.name, listing.species, listing.location, listing.seller]
          .join(" ")
          .toLowerCase()
          .includes(query))
    );

    browse.innerHTML = listings.length
      ? listings.map(listing =>
          '<article class="market-card">' +
          '<div class="market-photo"' +
          (listing.photo ? ' style="background-image:url(' + listing.photo + ')"' : "") +
          ">" +
          (listing.photo ? "" : "\u{1F3F5}") +
          '<span class="market-stage">' +
          escapeHtml(listing.stage || "Stage not recorded") +
          "</span></div>" +
          '<div class="market-card-body">' +
          '<div class="market-card-top"><div><h3>' +
          escapeHtml(listing.name) + "</h3><small>" +
          escapeHtml(listing.species || "Species not specified") +
          '</small></div><b class="market-price">' +
          formatPrice(listing.price) + "</b></div>" +
          '<p class="market-description">' +
          escapeHtml(listing.description || "No description provided.") + "</p>" +
          '<div class="market-meta"><span>' +
          escapeHtml(listing.location || "Location not specified") +
          "</span><span>By " + escapeHtml(listing.seller || "PLParent user") +
          "</span></div>" +
          '<button class="btn small market-interest" data-interest="' +
          escapeHtml(listing.id) + '">I\'m interested</button>' +
          (listing.sample
            ? '<small class="sample-note">Sample listing · demonstration only</small>'
            : "") +
          "</div></article>"
        ).join("")
      : '<div class="empty">No plants match your search.</div>';

    browse.querySelectorAll("[data-interest]").forEach(button => {
      button.addEventListener("click", () => showInterest(button.dataset.interest));
    });
  }

  function drawMine() {
    const listings = state.marketListings.slice().reverse();
    mine.innerHTML = listings.length
      ? listings.map(listing => {
          const interestCount = state.marketInterests.filter(
            interest => interest.listingId === listing.id
          ).length;

          return '<article class="my-listing"><div><b>' +
            escapeHtml(listing.name) + "</b><small>" +
            escapeHtml(listing.stage) + " · " + formatPrice(listing.price) +
            " · " + (listing.status === "sold" ? "Sold" : "Active") +
            " · " + interestCount + " interested</small></div>" +
            '<div class="actions">' +
            (listing.status !== "sold"
              ? '<button class="btn small" data-sold="' + listing.id + '">Mark sold</button>'
              : "") +
            '<button class="btn small ghost" data-remove-listing="' +
            listing.id + '">Remove</button></div></article>';
        }).join("")
      : '<div class="empty">You have not listed any plants yet.</div>';

    mine.querySelectorAll("[data-sold]").forEach(button => {
      button.addEventListener("click", () => {
        const listing = state.marketListings.find(
          item => item.id === button.dataset.sold
        );
        if (listing) listing.status = "sold";
        saveData();
        drawMine();
        drawBrowse();
      });
    });

    mine.querySelectorAll("[data-remove-listing]").forEach(button => {
      button.addEventListener("click", () => {
        if (confirm("Remove this listing from Market?")) {
          state.marketListings = state.marketListings.filter(
            item => item.id !== button.dataset.removeListing
          );
          saveData();
          drawMine();
          drawBrowse();
        }
      });
    });
  }

  function refreshPlants() {
    plantSelect.innerHTML = state.plants.length
      ? state.plants.map(plant =>
          '<option value="' + plant.id + '">' + escapeHtml(plant.name) + "</option>"
        ).join("")
      : '<option value="">Add a plant first</option>';

    $("#noMarketPlants").hidden = state.plants.length > 0;
    $("#marketSellForm").querySelector('button[type="submit"]').disabled =
      state.plants.length === 0;
  }

  function showInterest(id) {
    const listing = allListings().find(item => item.id === id);
    if (!listing) return;

    if (listing.sample) {
      alert("This is a sample listing. No seller will receive an enquiry.");
      return;
    }

    if (!state.marketInterests.some(item => item.listingId === id)) {
      state.marketInterests.push({
        id: makeId(),
        listingId: id,
        date: today(),
        buyer: state.user ? state.user.name : "Guest"
      });
      saveData();
    }

    alert("Your interest has been recorded in this browser.");
  }

  tabButtons.forEach(button => {
    button.addEventListener("click", () => {
      tabButtons.forEach(tab => tab.classList.toggle("on", tab === button));
      panels.forEach(panel =>
        panel.hidden = panel.dataset.marketPanel !== button.dataset.marketTab
      );
    });
  });

  $("#sellJump").addEventListener("click", () => {
    document.querySelector('[data-market-tab="sell"]').click();
  });

  search.addEventListener("input", drawBrowse);
  stageFilter.addEventListener("change", drawBrowse);

  $("#marketSellForm").addEventListener("submit", event => {
    event.preventDefault();
    const form = event.target;
    const plant = plantById(form.plant.value);

    if (!plant) {
      $("#marketErr").textContent = "Add a plant before listing it.";
      return;
    }

    const price = Number(form.price.value);
    if (!Number.isFinite(price) || price <= 0) {
      $("#marketErr").textContent = "Enter a valid selling price.";
      return;
    }

    const finish = photo => {
      plant.currentStage = form.stage.value;
      state.marketListings.push({
        id: makeId(),
        plantId: plant.id,
        name: plant.name,
        species: plant.species || "",
        stage: form.stage.value,
        price,
        description: form.description.value.trim(),
        location: form.location.value.trim() || "Location not specified",
        seller: state.user ? state.user.name : "PLParent seller",
        photo: photo || plant.photo || "",
        status: "active",
        created: today()
      });

      addLog("You listed " + plant.name + " on Market");
      saveData();
      form.reset();
      $("#marketErr").textContent = "";
      drawBrowse();
      drawMine();
      refreshPlants();

      document.querySelector('[data-market-tab="my"]').click();
      alert("Your plant listing has been added.");
    };

    const photo = form.photo.files[0];
    photo ? readPhoto(photo, finish) : finish("");
  });

  plantSelect.addEventListener("change", () => {
    const plant = plantById(plantSelect.value);
    $("#marketStage").value =
      plant && plant.currentStage ? plant.currentStage : "Seedling";
  });

  refreshPlants();
  if (state.plants.length) {
    const firstPlant = plantById(plantSelect.value);
    $("#marketStage").value =
      firstPlant && firstPlant.currentStage
        ? firstPlant.currentStage
        : "Seedling";
  }

  drawBrowse();
  drawMine();
}

// --- Coming soon ---
function initSoon() {
  $("#soonTitle").textContent =
    new URLSearchParams(location.search).get("p") || "This page";
}

// --- Ranking page ---
document.addEventListener("DOMContentLoaded", () => {
  renderNavigation();

  const page = document.body.dataset.page;
  const setup = {
    home: initHome,
    add: initAddPlant,
    plants: initPlants,
    schedule: initSchedule,
    record: initRecord,
    profile: initProfile,
    market: initMarket,
    ranking: () => renderRanking($("#ranking"), 10),
    soon: initSoon
  };

  if (setup[page]) setup[page]();
});