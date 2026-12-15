const STORAGE_KEY = "samenzijn-teamloting-roster-v1";

const teams = [
  { id: "belize", name: "Belize", flag: "assets/images/Belize-Flag.jpg" },
  { id: "burundi", name: "Burundi", flag: "assets/images/Burundi-Flag.jpg" },
  { id: "guyana", name: "Guyana", flag: "assets/images/Guyana-Flag.jpg" },
  { id: "kirgizie", name: "Kirgizië", flag: "assets/images/Kirgizie-Flag.jpg" }
];

const setupScreen = document.getElementById("setupScreen");
const participantsScreen = document.getElementById("participantsScreen");
const showScreen = document.getElementById("showScreen");
const teamSetupGrid = document.getElementById("teamSetupGrid");
const rosterForm = document.getElementById("rosterForm");
const formError = document.getElementById("formError");
const importFile = document.getElementById("importFile");
const exportButton = document.getElementById("exportButton");
const manageParticipantsButton = document.getElementById("manageParticipantsButton");
const backToParticipantsButton = document.getElementById("backToParticipantsButton");
const backToPresentationButton = document.getElementById("backToPresentationButton");
const participantsList = document.getElementById("participantsList");
const emptyParticipants = document.getElementById("emptyParticipants");
const fullscreenButton = document.getElementById("fullscreenButton");
const teamsBoard = document.getElementById("teamsBoard");
const revealKicker = document.getElementById("revealKicker");
const revealName = document.getElementById("revealName");
const revealAssignment = document.getElementById("revealAssignment");
const revealButton = document.getElementById("revealButton");
const keyboardHint = document.getElementById("keyboardHint");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");

let roster = null;
let revealQueue = [];
let revealedCount = 0;
let isSpinning = false;
let spinTimer = null;

function renderSetupFields(savedRoster = null) {
  teamSetupGrid.replaceChildren();

  teams.forEach((team, index) => {
    const savedTeam = savedRoster?.[index];
    const card = document.createElement("section");
    card.className = "team-setup-card";
    card.innerHTML = `
      <h2><img src="${team.flag}" alt="">${team.name}</h2>
      <div class="field">
        <label for="${team.id}-captain">Teamcaptain</label>
        <input id="${team.id}-captain" name="${team.id}-captain" autocomplete="off" required>
      </div>
      <div class="field">
        <label for="${team.id}-members">Overige teamleden</label>
        <textarea id="${team.id}-members" name="${team.id}-members" autocomplete="off" placeholder="Eén naam per regel"></textarea>
        <p class="field-hint">Zet iedere naam op een nieuwe regel. Deze volgorde wordt aangehouden.</p>
      </div>
    `;
    teamSetupGrid.append(card);

    const captainInput = document.getElementById(`${team.id}-captain`);
    const membersInput = document.getElementById(`${team.id}-members`);
    captainInput.value = savedTeam?.captain ?? "";
    membersInput.value = savedTeam?.members?.join("\n") ?? "";
  });
}

function getRosterFromForm() {
  const parsed = teams.map((team) => {
    const captain = document.getElementById(`${team.id}-captain`).value.trim();
    const members = document.getElementById(`${team.id}-members`).value
      .split(/\r?\n/)
      .map((name) => name.trim())
      .filter(Boolean);

    return { id: team.id, name: team.name, captain, members };
  });

  const names = parsed.flatMap((team) => [team.captain, ...team.members]);
  const normalizedNames = names.map((name) => name.toLocaleLowerCase("nl"));
  if (new Set(normalizedNames).size !== normalizedNames.length) {
    throw new Error("Iedere deelnemer mag maar één keer voorkomen. Controleer de namen en probeer opnieuw.");
  }

  return parsed;
}

function validateImportedRoster(value) {
  if (!Array.isArray(value) || value.length !== teams.length) {
    throw new Error("Dit reservebestand bevat niet precies de vier verwachte teams.");
  }

  const validated = teams.map((team, index) => {
    const entry = value[index];
    if (
      !entry ||
      entry.id !== team.id ||
      typeof entry.captain !== "string" ||
      !Array.isArray(entry.members) ||
      !entry.members.every((name) => typeof name === "string")
    ) {
      throw new Error(`De gegevens voor ${team.name} ontbreken of hebben een ongeldig formaat.`);
    }

    return {
      id: team.id,
      name: team.name,
      captain: entry.captain.trim(),
      members: entry.members.map((name) => name.trim()).filter(Boolean)
    };
  });

  if (validated.some((team) => !team.captain)) {
    throw new Error("Vul voor ieder team een captain in voordat je de reservekopie importeert.");
  }

  const names = validated.flatMap((team) => [team.captain, ...team.members]);
  if (new Set(names.map((name) => name.toLocaleLowerCase("nl"))).size !== names.length) {
    throw new Error("In dit bestand komt een naam meerdere keren voor.");
  }

  return validated;
}

function persistRoster(nextRoster) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextRoster));
  } catch (error) {
    throw new Error(`Opslaan in deze browser is mislukt: ${error.message}`);
  }
}

function createRevealQueue(savedRoster) {
  const queue = savedRoster.map((team) => ({
    teamId: team.id,
    teamName: team.name,
    name: team.captain,
    role: "captain"
  }));
  const maxMembers = Math.max(...savedRoster.map((team) => team.members.length));

  for (let round = 0; round < maxMembers; round += 1) {
    savedRoster.forEach((team) => {
      if (team.members[round]) {
        queue.push({
          teamId: team.id,
          teamName: team.name,
          name: team.members[round],
          role: "member"
        });
      }
    });
  }

  return queue;
}

function renderTeams() {
  teamsBoard.replaceChildren();

  teams.forEach((team) => {
    const card = document.createElement("article");
    card.className = "team-card";
    card.innerHTML = `
      <img class="team-flag" src="${team.flag}" alt="Vlag van ${team.name}">
      <div class="team-card-body">
        <h2>${team.name}</h2>
        <ul class="team-members" id="members-${team.id}" aria-label="Teamleden ${team.name}"></ul>
      </div>
    `;
    teamsBoard.append(card);
  });
}

function updateProgress() {
  const total = revealQueue.length;
  const percentage = total ? (revealedCount / total) * 100 : 0;
  progressBar.style.width = `${percentage}%`;
  progressText.textContent = `${revealedCount} van ${total} namen`;
}

function returnToPresentation() {
  setupScreen.hidden = true;
  participantsScreen.hidden = true;
  showScreen.hidden = false;
}

function showPresentation() {
  setupScreen.hidden = true;
  participantsScreen.hidden = true;
  showScreen.hidden = false;
  renderTeams();
  revealQueue = createRevealQueue(roster);
  revealedCount = 0;
  revealKicker.textContent = "Klaar voor de eerste naam?";
  revealName.textContent = "SamenZijn";
  revealAssignment.textContent = "De captains komen als eerste aan bod.";
  revealButton.disabled = revealQueue.length === 0;
  revealButton.textContent = revealQueue.length ? "Start de teamindeling" : "Er zijn nog geen namen ingevuld";
  keyboardHint.hidden = revealQueue.length === 0;
  updateProgress();
}

function showParticipants() {
  showScreen.hidden = true;
  setupScreen.hidden = true;
  participantsScreen.hidden = false;
  participantsList.replaceChildren();
  const names = roster ? roster.flatMap((team) => [team.captain, ...team.members]) : [];
  emptyParticipants.hidden = names.length > 0;

  names.forEach((name) => {
    const item = document.createElement("li");
    item.textContent = name;
    participantsList.append(item);
  });
}

function showPrivateSetup() {
  showScreen.hidden = true;
  participantsScreen.hidden = true;
  setupScreen.hidden = false;
  renderSetupFields(roster);
  formError.hidden = true;
}

function getNamesForCurrentRound(current) {
  return revealQueue
    .slice(revealedCount)
    .filter((entry) => entry.role === current.role)
    .map((entry) => entry.name);
}

function addRevealedMember(entry) {
  const list = document.getElementById(`members-${entry.teamId}`);
  const listItem = document.createElement("li");
  listItem.textContent = entry.name;
  if (entry.role === "captain") {
    listItem.className = "captain";
    listItem.setAttribute("aria-label", `${entry.name}, teamcaptain`);
  }
  list.append(listItem);
}

function revealNextName() {
  if (isSpinning || revealedCount >= revealQueue.length) {
    return;
  }

  if (revealButton.textContent === "Start de teamindeling") {
    revealButton.textContent = "Volgende naam";
  }

  const selected = revealQueue[revealedCount];
  const candidates = getNamesForCurrentRound(selected);
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = prefersReducedMotion ? 250 : 1900;
  const interval = prefersReducedMotion ? 80 : 65;
  const startedAt = Date.now();

  isSpinning = true;
  revealButton.disabled = true;
  revealName.classList.add("is-spinning");
  revealKicker.textContent = selected.role === "captain" ? "De teamcaptains" : "De teamleden";
  revealAssignment.textContent = "De namen draaien...";

  spinTimer = window.setInterval(() => {
    const randomName = candidates[Math.floor(Math.random() * candidates.length)];
    revealName.textContent = randomName;

    if (Date.now() - startedAt >= duration) {
      window.clearInterval(spinTimer);
      spinTimer = null;
      revealName.textContent = selected.name;
      revealName.classList.remove("is-spinning");
      revealAssignment.textContent = `${selected.name} hoort bij team ${selected.teamName}`;
      addRevealedMember(selected);
      revealedCount += 1;
      updateProgress();
      isSpinning = false;

      if (revealedCount === revealQueue.length) {
        revealKicker.textContent = "De teamindeling is compleet";
        revealButton.textContent = "Alle namen zijn bekend";
        keyboardHint.hidden = true;
      } else {
        revealButton.disabled = false;
        revealButton.textContent = "Volgende naam";
      }
    }
  }, interval);
}

rosterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  formError.hidden = true;

  try {
    roster = getRosterFromForm();
    persistRoster(roster);
    showPresentation();
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
});

exportButton.addEventListener("click", () => {
  try {
    const data = getRosterFromForm();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = "samenzijn-teamindeling-reservekopie.json";
    link.click();
    URL.revokeObjectURL(downloadUrl);
    formError.hidden = true;
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
});

importFile.addEventListener("change", async () => {
  const [file] = importFile.files ?? [];
  if (!file) {
    return;
  }

  try {
    const data = JSON.parse(await file.text());
    roster = validateImportedRoster(data);
    renderSetupFields(roster);
    persistRoster(roster);
    formError.hidden = true;
  } catch (error) {
    formError.textContent = error instanceof SyntaxError
      ? "Het geselecteerde bestand is geen geldige JSON-reservekopie."
      : error.message;
    formError.hidden = false;
  } finally {
    importFile.value = "";
  }
});

revealButton.addEventListener("click", revealNextName);

fullscreenButton.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
  } catch (error) {
    revealAssignment.textContent = `Volledig scherm starten is niet gelukt: ${error.message}`;
  }
});

document.addEventListener("keydown", (event) => {
  if (
    !participantsScreen.hidden &&
    event.ctrlKey &&
    event.shiftKey &&
    event.altKey &&
    event.code === "KeyL"
  ) {
    event.preventDefault();
    showPrivateSetup();
    return;
  }

  if (
    event.code !== "Space" ||
    showScreen.hidden ||
    isSpinning ||
    event.repeat
  ) {
    return;
  }

  event.preventDefault();
  revealNextName();
});

manageParticipantsButton.addEventListener("click", showParticipants);
backToParticipantsButton.addEventListener("click", showParticipants);
backToPresentationButton.addEventListener("click", returnToPresentation);

renderSetupFields();
renderTeams();

try {
  const storedRoster = localStorage.getItem(STORAGE_KEY);
  if (storedRoster) {
    roster = validateImportedRoster(JSON.parse(storedRoster));
    revealQueue = createRevealQueue(roster);
    revealButton.disabled = revealQueue.length === 0;
    revealButton.textContent = revealQueue.length ? "Start de teamindeling" : "Er zijn nog geen namen ingevuld";
    keyboardHint.hidden = revealQueue.length === 0;
    updateProgress();
  }
} catch (error) {
  formError.textContent = `De lokaal opgeslagen teamindeling kon niet worden geladen: ${error.message}`;
  formError.hidden = false;
}
