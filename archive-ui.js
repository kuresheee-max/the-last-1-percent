import { ADS, MESSAGES } from "./catalog.js";
const bmp = (name) =>
  '<img class="mini-icon" alt="" src="art/' + name + '.png">';
const push = (op, text) =>
  '<button class="btn" data-op="' + op + '">' + text + "</button>";
const pic = (key) =>
  '<img class="banner-bitmap" src="art/archive/' + key + '.png" alt="">';
const resource = (name) =>
  '<img class="resource" src="art/archive/' + name + '.png" alt="">';
const fileIcon = (ext) =>
  '<img class="file-icon" src="art/archive/file-' + ext + '.png" alt="">';
const address = (domain) =>
  '<div class="address-line">Address <samp>http://' + domain + "/</samp></div>";
const table = (heads, rows) =>
  '<table class="detail-grid"><thead><tr>' +
  heads.map((h) => "<th>" + h + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (row) => "<tr>" + row.map((v) => "<td>" + v + "</td>").join("") + "</tr>",
    )
    .join("") +
  "</tbody></table>";
const row = (a, b) =>
  '<div class="property"><b>' + a + "</b><span>" + b + "</span></div>";
const action = (text) =>
  '<div class="sys-actions">' + push("close", text) + "</div>";
const homepage = new Set(["guest", "homestead", "ring", "rodent"]);
const utility = new Set(["toast", "zip", "font", "spool", "tubes", "cursor"]);
export function archiveBody(key, variant = 0) {
  const [name, domain, blurb, button, file] = ADS[key];
  if (key === "auction")
    return (
      address(domain) +
      '<div class="auction-site"><div class="bid-nav"><b><em>O</em>-<i>B</i>id</b><small>Browse | Sell | My Page</small></div><div class="bid-sales"><aside>Categories<br><u>Toys</u><br><u>Collectibles</u><br><u>Robots</u></aside><main><b>Wind-up robot, used</b>' +
      pic(key) +
      "<small>Current bid <strong>$4.25</strong><br>Bid history (3) · 6m left</small></main></div></div>" +
      action(button)
    );
  if (key === "butler")
    return (
      address(domain) +
      '<div class="butler-site">' +
      pic(key) +
      '<b>What would you like to find?</b><div class="mock-field">my old home page</div><small>Popular questions &nbsp;·&nbsp; Help desk</small></div>' +
      action(button)
    );
  if (homepage.has(key)) {
    const copy = {
      guest: ["Sign my guestbook!", "Luv the page!!! — lilStar88"],
      homestead: ["Welcome to my corner of the Web", "Last updated 04/17/99"],
      ring: ["The After Dark WebRing", "Site 18 of 41 · Next →"],
      rodent: ["~* The midnight dance floor *~", "Loop 1 of infinity"],
    }[key];
    return (
      address(domain) +
      '<div class="personal-page ' +
      key +
      '">' +
      pic(key) +
      "<b>" +
      copy[0] +
      "</b><small>" +
      copy[1] +
      '</small><span class="hitcount">0 0 4 8 1 2</span></div>' +
      action(button)
    );
  }
  if (utility.has(key)) {
    const detail = {
      toast: table(
        ["Track", "Source", "Status"],
        [
          ["01", "MIXTAPE.WAV", "Complete"],
          ["02", "SIDE_B.WAV", "Underrun"],
        ],
      ),
      zip: table(
        ["Name", "Packed", "Disk"],
        [
          ["README.TXT", "804 B", "13"],
          [fileIcon("zip") + " PART014.ZIP", "1.4 MB", "14"],
        ],
      ),
      font: '<div class="font-sample">AaBbCc &amp;!?<small>Bubblez Heavy · TrueType</small></div>',
      spool: table(
        ["Document", "Pages", "Status"],
        [["REPORT.PRN", "80", "Paper jam"]],
      ),
      tubes: '<div class="ss-preview">' + pic(key) + "</div>",
      cursor:
        '<div class="paint-palette">' +
        [
          "#000",
          "#666",
          "#800000",
          "#808000",
          "#008000",
          "#008080",
          "#000080",
          "#800080",
          "#fff",
          "#c0c0c0",
          "#f00",
          "#ff0",
          "#0f0",
          "#0ff",
          "#00f",
          "#f0f",
        ]
          .map((color) => '<i style="background:' + color + '"></i>')
          .join("") +
        '</div><div class="cursor-file">' +
        fileIcon("ani") +
        " STARDUST.ANI <small>Animated Cursor</small></div>",
    }[key];
    return (
      '<div class="util-header"><img class="app-bitmap" src="art/archive/' +
      key +
      '.png" alt="">' +
      "<b>" +
      name +
      "</b><small>v2.1</small></div>" +
      detail +
      '<p class="sys-msg">' +
      blurb +
      "</p>" +
      action(button)
    );
  }
  if (key === "pager")
    return (
      '<div class="im-heading">' +
      resource("buddy") +
      '<b>BuzzBuddy<br>Instant Message</b></div><div class="transcript"><small>12:04 AM</small><br><b>sk8r_84:</b> u there??<br><b>sk8r_84:</b> *BUZZ*</div><div class="im-status">● Available</div>' +
      action(button)
    );
  if (key === "kennel")
    return (
      '<div class="pet-desktop">' +
      pic(key) +
      "<div>MUFFIN <span>Hunger ▮▮▮▯▯</span></div></div>" +
      action(button)
    );
  if (key === "chirp")
    return (
      address(domain) +
      '<div class="ringtone">' +
      pic(key) +
      "<b>Mono ringtones / Top 10</b><div>♫ 01 · Dialtone Disco <small>9 KB</small></div></div>" +
      action(button)
    );
  if (key === "club")
    return (
      '<div class="cd-offer">' +
      (variant % 2 ? resource("jewel") : pic(key)) +
      "<b>Your trial disc is inside!</b><small>56K ACCESS KIT • CD-ROM for PC</small></div>" +
      action(button)
    );
  return (
    address(domain) +
    '<div class="arcade-site">' +
    (variant % 2
      ? pic(key)
      : '<div class="card-felt"><i>7<br>♣</i><i>6<br>♥</i><i>5<br>♠</i><small>Sticky Arcade</small></div>') +
    "<small>Games &gt; " +
    (variant % 2 ? "Space Lunch" : "Klondike Deluxe") +
    "</small><b>Plug-in required</b><span>" +
    (variant % 2 ? file : "CARDS.SWF") +
    " · 183 KB</span></div>" +
    action(button)
  );
}
export function mailBody(p) {
  const [from, subject, quick] = MESSAGES[p.variant % MESSAGES.length];
  const isReply = Boolean(p.stage);
  return (
    '<div class="mail-tools">' +
    bmp("mail") +
    (isReply ? "New message" : "Postbox Express") +
    '</div><div class="mail-headers">' +
    row(
      isReply ? "To" : "From",
      from + " &lt;" + from.toLowerCase() + "@family.lan&gt;",
    ) +
    row("Subject", (isReply ? "Re: " : "") + subject) +
    "</div>" +
    (isReply
      ? '<label class="reply-label">Message<input maxlength="100" type="text" class="reply-text" autocomplete="off" placeholder="Type a reply"></label><div class="quick-reply"><button data-draft>Use “' +
        quick +
        '”</button></div><div class="sys-actions"><button class="btn" disabled data-op="send">Send</button></div>'
      : '<div class="mail-paper">' +
        subject +
        "<br>— " +
        from +
        '</div><div class="sys-actions">' +
        push("reply", "Reply") +
        "</div>")
  );
}
export function callBody(p) {
  const caller = ["Gran at home", "Gran at bingo", "Gran at the lanes"][
      p.variant % 3
    ],
    photo = [7, 6, 2][p.variant % 3];
  return (
    '<div class="cam-tools">' +
    resource("webcam") +
    ' DeskMeeting 2.1</div><div class="call-frame"><div class="webcam"><img src="art/grandma-' +
    photo +
    '.jpg" alt="' +
    caller +
    ' on webcam"><i>QCIF</i></div><div><b>Incoming call</b><p>' +
    caller +
    '</p><small>H.263 / 14.4k</small></div></div><div class="sys-actions">' +
    push("decline", "Decline call") +
    "</div>"
  );
}
export function disconnectBody() {
  return (
    '<div class="connection-error">' +
    resource("modem") +
    '<div><b>No Internet connection</b><p>Error 676 · The phone line is busy.</p></div></div><div class="sys-actions">' +
    push("tell-mom", "Tell mom to get off the phone") +
    "</div>"
  );
}
