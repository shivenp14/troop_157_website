import { announcements } from "./content.js";

function updateAnnouncementCount() {
  const countElement = document.getElementById("announcement-count");

  if (!countElement || announcements.length === 0) {
    return;
  }

  const count = announcements.length;
  const message = count === 1 ? "1 current announcement" : `${count} current announcements`;

  countElement.textContent = message;
  countElement.hidden = false;
}

updateAnnouncementCount();
