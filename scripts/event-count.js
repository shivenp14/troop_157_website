import { events } from "./content.js";

const eventCount = document.getElementById("event-count");

function updateEventCount() {
  if (!eventCount || events.length === 0) {
    return;
  }

  const count = events.length;
  eventCount.textContent = count === 1 ? "1 upcoming event" : `${count} upcoming events`;
  eventCount.hidden = false;
}

updateEventCount();
