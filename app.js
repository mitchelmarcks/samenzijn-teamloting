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
const revealPanel = document.querySelector(".reveal-panel");
const revealKicker = document.getElementById("revealKicker");
const revealAssignment = document.getElementById("revealAssignment");
const revealButton = document.getElementById("revealButton");
const keyboardHint = document.getElementById("keyboardHint");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");
const drawOverlay = document.getElementById("drawOverlay");
const drawOverlayKicker = document.getElementById("drawOverlayKicker");
const drawOverlayName = document.getElementById("drawOverlayName");
const drawOverlayMessage = document.getElementById("drawOverlayMessage");
const drawOverlayImage = document.getElementById("drawOverlayImage");
const drawOverlayAnswer = document.getElementById("drawOverlayAnswer");
const drawOverlayTeam = document.getElementById("drawOverlayTeam");
const puzzleTeamPicker = document.getElementById("puzzleTeamPicker");
const puzzleTeamButtons = document.getElementById("puzzleTeamButtons");
const puzzleSkipButton = document.getElementById("puzzleSkipButton");
const puzzleCount = document.getElementById("puzzleCount");
const confettiLayer = document.getElementById("confettiLayer");

let roster = null;
let puzzles = [];
let revealQueue = [];
let pendingPuzzles = [];
let revealedCount = 0;
let isSpinning = false;
let activePuzzle = null;
let membersSincePuzzle = 0;
let nextPuzzleAfter = 0;
let teamScores = Object.fromEntries(teams.map((team) => [team.id, 0]));
let spinTimer = null;
let completionTimer = null;
let finalStatusFadeTimer = null;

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
  const teamEntries = Array.isArray(value) ? value : value?.teams;
  const puzzleEntries = Array.isArray(value) ? [] : value?.puzzles ?? [];

  if (!Array.isArray(teamEntries) || teamEntries.length !== teams.length) {
    throw new Error("Dit reservebestand bevat niet precies de vier verwachte teams.");
  }

  const validated = teams.map((team, index) => {
    const entry = teamEntries[index];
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

  if (!Array.isArray(puzzleEntries)) {
    throw new Error("De eigenschap 'puzzles' moet een lijst zijn.");
  }

  const validatedPuzzles = puzzleEntries.map((puzzle, index) => {
    const prompt = typeof puzzle?.prompt === "string" ? puzzle.prompt.trim() : "";
    const image = typeof puzzle?.image === "string" ? puzzle.image.trim() : "";
    if (
      !puzzle ||
      (puzzle.prompt !== undefined && typeof puzzle.prompt !== "string") ||
      typeof puzzle.answer !== "string" ||
      !puzzle.answer.trim() ||
      (puzzle.image !== undefined && typeof puzzle.image !== "string") ||
      (puzzle.points !== undefined && (!Number.isInteger(puzzle.points) || puzzle.points < 1)) ||
      (!prompt && !image)
    ) {
      throw new Error(`Raadsel ${index + 1} moet een vraag of afbeelding, een antwoord en geldige punten bevatten.`);
    }

    return {
      prompt,
      answer: puzzle.answer.trim(),
      image,
      points: puzzle.points ?? 1
    };
  });

  return { teams: validated, puzzles: validatedPuzzles };
}

function persistSetup(nextRoster, nextPuzzles) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ teams: nextRoster, puzzles: nextPuzzles }));
  } catch (error) {
    throw new Error(`Opslaan in deze browser is mislukt: ${error.message}`);
  }
}

function shuffleItems(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

function randomPuzzleGap() {
  return 1 + Math.floor(Math.random() * 3);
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
        <div class="team-card-heading">
          <h2>${team.name}</h2>
          <p class="team-score" id="score-${team.id}">0 punten</p>
        </div>
        <ul class="team-members" id="members-${team.id}" aria-label="Teamleden ${team.name}"></ul>
      </div>
    `;
    teamsBoard.append(card);
  });

  updateTeamScores();
}

function updateTeamScores() {
  teams.forEach((team) => {
    const score = teamScores[team.id] ?? 0;
    const scoreElement = document.getElementById(`score-${team.id}`);
    if (scoreElement) {
      scoreElement.textContent = `${score} ${score === 1 ? "punt" : "punten"}`;
    }
  });
}

function updateProgress() {
  const total = revealQueue.length;
  const percentage = total ? (revealedCount / total) * 100 : 0;
  progressBar.style.width = `${percentage}%`;
  progressText.textContent = `${revealedCount} van ${total} namen`;
}

function setOverlayName(name) {
  drawOverlayName.textContent = name;
  drawOverlayName.style.fontSize = "";

  const availableWidth = drawOverlayName.clientWidth;
  const textWidth = drawOverlayName.scrollWidth;
  if (availableWidth > 0 && textWidth > availableWidth) {
    const currentFontSize = Number.parseFloat(window.getComputedStyle(drawOverlayName).fontSize);
    drawOverlayName.style.fontSize = `${currentFontSize * (availableWidth / textWidth) * 0.96}px`;
  }
}

function createConfetti() {
  const colors = ["#f2c65d", "#8fd4a3", "#f7f8ef", "#eb846c", "#75bce8"];
  const pieceCount = 150;
  confettiLayer.replaceChildren();

  for (let index = 0; index < pieceCount; index += 1) {
    const piece = document.createElement("span");
    const horizontalStart = Math.round(((index + Math.random()) / pieceCount) * window.innerWidth);
    const horizontalDrift = Math.round((Math.random() - 0.5) * 280);
    piece.className = "confetti-piece";
    piece.style.setProperty("--confetti-start-x", `${horizontalStart}px`);
    piece.style.setProperty("--confetti-drift", `${horizontalDrift}px`);
    piece.style.setProperty("--confetti-delay", `${Math.random() * 350}ms`);
    piece.style.setProperty("--confetti-color", colors[index % colors.length]);
    piece.style.setProperty("--confetti-size", `${8 + Math.random() * 10}px`);
    piece.style.setProperty("--confetti-length", `${14 + Math.random() * 18}px`);
    confettiLayer.append(piece);
  }
}

function fitPresentationToViewport() {
  if (!drawOverlay.hidden) {
    setOverlayName(drawOverlayName.textContent);
  }
}

function returnToPresentation() {
  setupScreen.hidden = true;
  participantsScreen.hidden = true;
  showScreen.hidden = false;
}

function showPresentation() {
  window.clearTimeout(finalStatusFadeTimer);
  finalStatusFadeTimer = null;
  revealPanel.classList.remove("is-finalized");
  setupScreen.hidden = true;
  participantsScreen.hidden = true;
  showScreen.hidden = false;
  teamScores = Object.fromEntries(teams.map((team) => [team.id, 0]));
  renderTeams();
  revealQueue = createRevealQueue(roster);
  pendingPuzzles = shuffleItems(puzzles);
  revealedCount = 0;
  activePuzzle = null;
  membersSincePuzzle = 0;
  nextPuzzleAfter = randomPuzzleGap();
  revealKicker.textContent = "Klaar voor de eerste naam?";
  revealAssignment.textContent = "De captains komen als eerste aan bod.";
  keyboardHint.textContent = "De spatiebalk laat de volgende naam of het volgende raadsel verschijnen";
  updateNextAction();
  updatePuzzleCount();
  updateProgress();
}

function updateNextAction() {
  if (revealedCount < revealQueue.length) {
    revealButton.disabled = false;
    revealButton.textContent = revealedCount === 0 ? "Start de teamindeling" : "Volgende naam";
    setKeyboardHintVisible(true);
    return;
  }

  if (pendingPuzzles.length > 0) {
    revealButton.disabled = false;
    revealButton.textContent = "Volgend raadsel";
    setKeyboardHintVisible(true);
    return;
  }

  revealButton.disabled = true;
  revealButton.textContent = revealQueue.length ? "Teamindeling compleet" : "Er zijn nog geen namen ingevuld";
  setKeyboardHintVisible(false);
}

function setKeyboardHintVisible(visible) {
  keyboardHint.hidden = false;
  keyboardHint.textContent = visible
    ? "De spatiebalk laat de volgende naam of het volgende raadsel verschijnen"
    : "";
  keyboardHint.setAttribute("aria-hidden", String(!visible));
}

function updatePuzzleCount() {
  puzzleCount.textContent = `${puzzles.length} ${puzzles.length === 1 ? "raadsel" : "raadsels"} in de reservekopie`;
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

function getRemainingNames() {
  return revealQueue
    .slice(revealedCount)
    .map((entry) => entry.name);
}

function addRevealedMember(entry) {
  const list = document.getElementById(`members-${entry.teamId}`);
  const listItem = document.createElement("li");
  if (entry.role === "captain") {
    listItem.className = "captain";
    listItem.setAttribute("aria-label", `${entry.name}, teamcaptain`);
    listItem.textContent = `${entry.name} (C)`;
  } else {
    listItem.textContent = entry.name;
  }
  list.append(listItem);
}

function revealNextName() {
  if (isSpinning) {
    return;
  }

  const captainsAreRevealed = revealedCount >= teams.length;
  const namesAreRevealed = revealedCount >= revealQueue.length;
  if (
    captainsAreRevealed &&
    pendingPuzzles.length > 0 &&
    (namesAreRevealed || membersSincePuzzle >= nextPuzzleAfter)
  ) {
    showPuzzle(pendingPuzzles.shift());
    return;
  }

  if (namesAreRevealed) {
    updateNextAction();
    return;
  }

  const selected = revealQueue[revealedCount];
  const candidates = getRemainingNames();
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [candidates[index], candidates[randomIndex]] = [candidates[randomIndex], candidates[index]];
  }

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = 3800;
  const interval = Math.min(prefersReducedMotion ? 180 : 120, duration / candidates.length);
  const startedAt = Date.now();
  let spinIndex = 0;

  isSpinning = true;
  revealButton.disabled = true;
  drawOverlay.hidden = false;
  drawOverlay.classList.remove("is-celebrating");
  drawOverlay.classList.remove("is-interlude");
  drawOverlayKicker.textContent = "De volgende naam";
  drawOverlayName.hidden = false;
  drawOverlayMessage.hidden = true;
  drawOverlayTeam.textContent = "";
  setOverlayName(candidates[0]);
  revealKicker.textContent = selected.role === "captain" ? "De teamcaptains" : "De teamleden";
  revealAssignment.textContent = "De namen draaien...";

  spinTimer = window.setInterval(() => {
    setOverlayName(candidates[spinIndex % candidates.length]);
    spinIndex += 1;

    if (Date.now() - startedAt >= duration) {
      window.clearInterval(spinTimer);
      spinTimer = null;
      drawOverlay.classList.add("is-celebrating");
      drawOverlayKicker.textContent = "De naam is gevallen";
      setOverlayName(selected.name);
      drawOverlayTeam.textContent = `Team ${selected.teamName}`;
      createConfetti();
      revealAssignment.textContent = selected.role === "captain"
        ? `${selected.name} is captain van team ${selected.teamName}`
        : `${selected.name} hoort bij team ${selected.teamName}`;
      completionTimer = window.setTimeout(() => {
        drawOverlay.hidden = true;
        drawOverlay.classList.remove("is-celebrating");
        confettiLayer.replaceChildren();
        addRevealedMember(selected);
        revealedCount += 1;
        if (selected.role === "member") {
          membersSincePuzzle += 1;
        }
        updateProgress();
        isSpinning = false;
        completionTimer = null;
        updateNextAction();
        if (selected.role === "member" && revealedCount === revealQueue.length) {
          window.clearTimeout(finalStatusFadeTimer);
          finalStatusFadeTimer = window.setTimeout(() => {
            revealPanel.classList.add("is-finalized");
            finalStatusFadeTimer = null;
          }, 3000);
        }
      }, 4000);
    }
  }, interval);
}

function showPuzzle(puzzle) {
  window.clearTimeout(finalStatusFadeTimer);
  finalStatusFadeTimer = null;
  revealPanel.classList.remove("is-finalized");
  activePuzzle = puzzle;
  isSpinning = true;
  revealButton.disabled = true;
  drawOverlay.hidden = false;
  drawOverlay.classList.remove("is-celebrating");
  drawOverlay.classList.add("is-puzzle");
  drawOverlayKicker.textContent = "Raadsel tussendoor";
  drawOverlayName.hidden = true;
  drawOverlayMessage.textContent = puzzle.prompt;
  drawOverlayMessage.hidden = !puzzle.prompt;
  drawOverlayImage.hidden = !puzzle.image;
  if (puzzle.image) {
    drawOverlayImage.src = puzzle.image;
    drawOverlayImage.alt = "Afbeelding bij het raadsel";
  }
  drawOverlayAnswer.hidden = true;
  drawOverlayAnswer.textContent = "";
  drawOverlayTeam.textContent = "";
  puzzleTeamPicker.hidden = false;
  puzzleTeamButtons.replaceChildren();

  teams.forEach((team, index) => {
    const button = document.createElement("button");
    button.className = "button button-secondary";
    button.type = "button";
    button.textContent = `${team.name} (${index + 1})`;
    button.addEventListener("click", () => resolvePuzzle(team));
    puzzleTeamButtons.append(button);
  });

  revealAssignment.textContent = "Wacht op het juiste antwoord en registreer het eerste team dat het roept.";
  revealKicker.textContent = "Raadsel tussendoor";
}

function resolvePuzzle(winningTeam) {
  if (!activePuzzle) {
    return;
  }

  if (winningTeam) {
    teamScores[winningTeam.id] += activePuzzle.points;
    updateTeamScores();
    drawOverlayKicker.textContent = `Punt${activePuzzle.points === 1 ? "" : "en"} voor ${winningTeam.name}`;
    drawOverlayTeam.textContent = `+${activePuzzle.points} ${activePuzzle.points === 1 ? "punt" : "punten"}`;
    createConfetti();
    drawOverlay.classList.add("is-celebrating");
  } else {
    drawOverlayKicker.textContent = "Geen punten deze ronde";
    drawOverlayTeam.textContent = "";
  }

  puzzleTeamPicker.hidden = true;
  drawOverlayAnswer.textContent = `Oplossing: ${activePuzzle.answer}`;
  drawOverlayAnswer.hidden = false;

  completionTimer = window.setTimeout(() => {
    drawOverlay.hidden = true;
    drawOverlay.classList.remove("is-celebrating", "is-puzzle");
    drawOverlayMessage.hidden = true;
    drawOverlayImage.hidden = true;
    drawOverlayAnswer.hidden = true;
    drawOverlayName.hidden = false;
    drawOverlayTeam.textContent = "";
    confettiLayer.replaceChildren();
    activePuzzle = null;
    isSpinning = false;
    completionTimer = null;
    membersSincePuzzle = 0;
    nextPuzzleAfter = randomPuzzleGap();
    updateNextAction();
  }, 3200);
}

rosterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  formError.hidden = true;

  try {
    roster = getRosterFromForm();
    persistSetup(roster, puzzles);
    showPresentation();
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
});

exportButton.addEventListener("click", () => {
  try {
    const data = { teams: getRosterFromForm(), puzzles };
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
    const setup = validateImportedRoster(data);
    roster = setup.teams;
    puzzles = setup.puzzles;
    renderSetupFields(roster);
    persistSetup(roster, puzzles);
    updatePuzzleCount();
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
puzzleSkipButton.addEventListener("click", () => resolvePuzzle(null));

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

  if (activePuzzle && !puzzleTeamPicker.hidden && /^[1-4]$/.test(event.key) && !event.repeat) {
    event.preventDefault();
    resolvePuzzle(teams[Number(event.key) - 1]);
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

window.addEventListener("resize", fitPresentationToViewport);

renderSetupFields();
renderTeams();

try {
  const storedRoster = localStorage.getItem(STORAGE_KEY);
  if (storedRoster) {
    const setup = validateImportedRoster(JSON.parse(storedRoster));
    roster = setup.teams;
    puzzles = setup.puzzles;
    revealQueue = createRevealQueue(roster);
    pendingPuzzles = shuffleItems(puzzles);
    updateNextAction();
    updateProgress();
  }
  updatePuzzleCount();
} catch (error) {
  formError.textContent = `De lokaal opgeslagen teamindeling kon niet worden geladen: ${error.message}`;
  formError.hidden = false;
}
