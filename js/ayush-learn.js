// Learn tab of the AYUSH page: reading material with pictures (openly licensed images in assets/ayush) and text only.
// The 3D explorers and games live in the Interactive tab (js/ayush.js).
import { esc } from "./session.js";
import { CHAKRAS, PATTERNS, DOSHAS, AGNI_METRICS, KOSHAS, VAYUS, SENSES } from "./ayush-data.js";

function airwayChips() {
  const steps = ["Nose", "Pharynx", "Larynx", "Trachea", "Main bronchi", "Lungs"];
  return `<div class="ay-flow">${steps.map((s) => `<span>${s}</span>`).join("<i>&rarr;</i>")}</div>`;
}

// ---------- pages ----------
// Pictures (openly licensed, stored in assets/ayush/) with their credit line
const IMG = "../assets/ayush/";
const photo = (file, alt, cap, credit, { light = true, tall = false } = {}) =>
  `<figure class="ay-figure ay-photo${light ? " light" : ""}${tall ? " tall" : ""}">
    <img src="${IMG}${file}" alt="${alt}" loading="lazy" decoding="async">
    <figcaption>${cap}<small>${credit}</small></figcaption></figure>`;
const COMMONS = (title) => `https://commons.wikimedia.org/wiki/File:${title}`;
const credit = (who, lic, title) => `Image: ${who}, ${lic}, via <a href="${COMMONS(title)}" target="_blank" rel="noopener">Wikimedia Commons</a>`;
const open3d = (key, label) => `<button class="btn secondary small" data-open="${key}">${label} &rarr;</button>`;

function pranayama() {
  return `
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>Pranayama: control of the breath</h2>
      <p><b>Pranayama</b> (prana = life force, ayama = extension) is the Yoga practice of slow, deliberate breathing.
        Each breath has four parts: <b>puraka</b> (inhale), <b>antara kumbhaka</b> (hold after inhaling),
        <b>rechaka</b> (exhale) and <b>bahya kumbhaka</b> (hold after exhaling).</p>
      <p>Anatomically, the main muscle of breathing is the <b>diaphragm</b>. As it contracts it flattens and moves down,
        the ribs swing up and out (the pump-handle and bucket-handle movements), and the lungs fill from the bottom up.
        Slow yogic breathing uses this full range, including the lower lobes that quick chest breathing leaves underused.</p>
      <p>Breathing out at rest is passive: the diaphragm and the external intercostal muscles relax, and the elastic lungs
        and chest wall spring back, pushing the air out.</p>
      ${open3d("x-pranayama", "Watch it breathe in 3D")}
    </div>
    ${photo("inspiration-expiration.jpg", "Side view of the chest during inspiration and expiration, showing the diaphragm and ribs",
      "Inspiration: the diaphragm contracts and the chest expands. Expiration: both relax.",
      credit("OpenStax College", "CC BY 3.0", "2316_Inspiration_and_Expiration.jpg"))}
  </section>
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>The path of the breath</h2>
      <p>Air enters through the <b>nose</b>, where the nasal conchae warm, moisten and filter it. It passes the
        <b>pharynx</b> and <b>larynx</b> (voice box), runs down the <b>trachea</b>, splits at the carina into the two
        <b>main bronchi</b>, and branches again and again until it reaches about 300 million <b>alveoli</b>, tiny air sacs
        wrapped in capillaries where oxygen passes into the blood.</p>
      ${airwayChips()}
      <p>Pranayama is done through the nose: nasal breathing is slower, filters the air and gives the gentle resistance
        that makes long, even breaths possible.</p>
    </div>
    ${photo("respiratory-system.png", "Labelled diagram of the human respiratory system from the nose to the alveoli",
      "The respiratory tract from the nose to the alveoli, with the diaphragm below the lungs.",
      credit("LadyofHats, Jmarchn", "public domain", "Respiratory_system_complete_en.svg"))}
  </section>
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>Breathing patterns</h2>
      ${PATTERNS.map((p) => `<p><b>${esc(p.name)}</b> (${p.phases.filter(Boolean).join("-")}): ${esc(p.note)}</p>`).join("")}
      <p class="muted small">Never strain. Stop if you feel light-headed, and keep holds short when starting out.</p>
    </div>
    ${photo("pranayama-practice.jpg", "A yoga teacher sitting cross-legged practising alternate-nostril breathing",
      "Nadi Shodhana (alternate-nostril breathing): the right thumb closes one nostril at a time.",
      credit("Pinkpanther0", "CC BY 4.0", "Yoga_instructor_practising_Pranayama.jpg"), { light: false, tall: true })}
  </section>
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>The seven chakras</h2>
      <p>Yoga describes a central channel, the <b>sushumna nadi</b>, running along the spine, with seven <b>chakras</b> (wheels)
        from the base of the spine to the crown. They are a traditional model of subtle energy, not anatomical organs,
        but each is placed at a level that can be found on the body:</p>
      <ul class="ay-dl">${CHAKRAS.map((c) => `<li><i style="--c:${c.color}"></i><div><b>${esc(c.name)}</b> <span class="muted">${esc(c.en)}</span>
        <small>${esc(c.level)} · ${esc(c.element)} · bija <b>${esc(c.bija)}</b> · ${c.petals} petals</small></div></li>`).join("")}</ul>
      ${open3d("x-pranayama", "See the chakras light up")}
    </div>
    ${photo("chakras-map.svg", "Seated figure in meditation with the seven chakras marked along the spine, from the base to the crown",
      "The seven chakras from Muladhara (base of the spine) to Sahasrara (crown).",
      credit("mpan", "CC0", "Chakras_map.svg"))}
  </section>`;
}

function dosha() {
  const keys = ["vata", "pitta", "kapha"];
  return `
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>The three doshas</h2>
      <p>Ayurveda describes three functional principles, the <b>doshas</b>, each made of two of the five elements.
        Everyone has all three; their natural balance at birth is your <b>prakriti</b> (constitution).
        The body types are often compared with the Western somatotypes:</p>
      <ul class="ay-dl">${keys.map((k) => `<li><i style="--c:${DOSHAS[k].color}"></i><div><b style="color:${DOSHAS[k].color}">${esc(DOSHAS[k].name)}</b> <span class="muted">${esc(DOSHAS[k].elements)}</span><small>${esc(DOSHAS[k].body)}</small></div></li>`).join("")}</ul>
    </div>
    ${photo("somatotypes.jpg", "Three male figures side by side: a slim ectomorph, a muscular mesomorph and a broad endomorph",
      "Ectomorph (thin, like Vata), mesomorph (muscular, like Pitta) and endomorph (broad, like Kapha). Labels in French.",
      credit("Granito diaz", "CC BY-SA 4.0", "Somatotype-fr.jpg"))}
  </section>
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>Agni: the digestive fire</h2>
      <p><b>Jatharagni</b>, the main digestive fire, is placed in the stomach and small intestine. Its strength follows the dosha:</p>
      ${keys.map((k) => `<p><b style="color:${DOSHAS[k].color}">${esc(DOSHAS[k].agni)}.</b> ${esc(DOSHAS[k].digestion)}</p>`).join("")}
    </div>
    ${photo("stomach.jpg", "Labelled cut-away of the stomach showing its muscle layers, fundus, body and pylorus",
      "The stomach, the seat of jatharagni: its three muscle layers churn food while acid and enzymes digest it.",
      credit("OpenStax College", "CC BY 3.0", "2414_Stomach.jpg"))}
  </section>
  <section class="ay-sec wide">
    <h2>Side by side</h2>
    <div class="ay-table-wrap"><table class="ay-table">
      <thead><tr><th></th>${keys.map((k) => `<th style="color:${DOSHAS[k].color}">${esc(DOSHAS[k].name)}</th>`).join("")}</tr></thead>
      <tbody>
        <tr><th>Elements</th>${keys.map((k) => `<td>${esc(DOSHAS[k].elements)}</td>`).join("")}</tr>
        <tr><th>Frame</th>${keys.map((k) => `<td>${esc(DOSHAS[k].body)}</td>`).join("")}</tr>
        <tr><th>Qualities (gunas)</th>${keys.map((k) => `<td>${DOSHAS[k].gunas.map(esc).join(", ")}</td>`).join("")}</tr>
        ${AGNI_METRICS.map((m) => `<tr><th>${esc(m.label)}</th>${["v", "p", "k"].map((x, i) => `<td><span class="ay-mini"><b style="width:${m[x]}%;background:${DOSHAS[keys[i]].color}"></b></span></td>`).join("")}</tr>`).join("")}
      </tbody>
    </table></div>
  </section>`;
}

// Short notes on the two subtle sheaths (shown as points 4 and 5 of the list)
const KOSHA_NOTES = [
  {
    name: "Vijnanamaya",
    photo: ["meditation-seated.jpg", "A woman sitting cross-legged on a mat on the beach in meditation",
      "Meditation, Dharana and Svadhyaya train Buddhi, the discerning intellect of Vijnanamaya.",
      ["Cohen Van der Velde", "CC BY 2.0", "Meditation_sitting_pose_siddhasana_yoga_Gloria.jpg"]],
    notes: [
      "Fourth sheath of human existence.",
      "Represents intellect and wisdom.",
      "Associated with Buddhi (intellect).",
      "Responsible for reasoning, discrimination and decision-making.",
      "Practices: Meditation, Dharana and Svadhyaya.",
    ],
  },
  {
    name: "Anandamaya",
    photo: ["yoga-nidra-savasana.jpg", "A group of people lying on their backs on white sheets in Savasana, the resting pose used for Yoga Nidra",
      "Yoga Nidra is practised lying in Savasana: deep, conscious relaxation towards the inner peace of Anandamaya.",
      ["Biswarup Ganguly", "CC BY 3.0", "Savasana_-_International_Day_of_Yoga_Celebration_-_NCSM_-_Kolkata_2017-06-21_2395.JPG"]],
    notes: [
      "Fifth and innermost sheath.",
      "Represents bliss and inner happiness.",
      "Associated with Ananda (bliss).",
      "Promotes inner peace, contentment and spiritual awareness.",
      "Practices: Yoga Nidra, Dhyana and Bhakti Yoga.",
    ],
  },
];

function kosha() {
  return `
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>Pancha Kosha: the five sheaths</h2>
      <p>The Taittiriya Upanishad describes a person as five nested sheaths (<b>koshas</b>), from the dense physical body
        outside to the subtlest layer at the centre:</p>
      <ol class="ay-ol">${KOSHAS.slice(0, 3).map((k) => `<li><b>${esc(k.name)}</b> <span class="muted">${esc(k.en)}</span><br><small>${esc(k.text)}</small></li>`).join("")}</ol>
      ${open3d("x-kosha", "Peel the layers in 3D")}
    </div>
    ${photo("yogin-kundalini.jpg", "Traditional Indian painting of a seated yogi with the chakras drawn along the central channel of the body",
      "A traditional painting of the subtle body: a seated yogi with the central channel and chakras. Annamaya is the visible body; the inner sheaths are subtler.",
      credit("unknown artist", "public domain", "Yogin_in_meditation_chakras_kundalini_snake.jpg"), { light: false, tall: true })}
  </section>${KOSHA_NOTES.map((k, i) => `
  <section class="ay-sec">
    <div class="ay-sec-text">
      <span class="ay-num">${i + 4}</span>
      <h2>${esc(k.name)} Kosha</h2>
      <ul class="ay-notes">${k.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
    </div>
    ${photo(k.photo[0], k.photo[1], k.photo[2], credit(...k.photo[3]), { light: false })}
  </section>`).join("")}
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>Pranamaya: the five vayus</h2>
      <p>The vital sheath is moved by prana, described as five <b>vayus</b> (winds), each with a direction and a seat in the body:</p>
      <ul class="ay-dl">${VAYUS.map((v) => `<li><i style="--c:${v.color}"></i><div><b style="color:${v.color}">${esc(v.name)}</b> <span class="muted">${esc(v.dir)}</span><small>${esc(v.seat)} · ${esc(v.role)}</small></div></li>`).join("")}</ul>
    </div>
    ${photo("digestive-system.png", "Labelled diagram of the digestive tract from the mouth to the anus",
      "Where three vayus work on the body: Udana at the throat, Samana at the stomach and small intestine, Apana in the colon and pelvis. Prana works in the chest and Vyana through the whole body.",
      credit("Mariana Ruiz, Jmarchn", "public domain", "Digestive_system_diagram_en.svg"), { tall: true })}
  </section>
  <section class="ay-sec">
    <div class="ay-sec-text">
      <h2>Manomaya: senses and emotion</h2>
      <p>The mental sheath receives the world through the five <b>jnanendriyas</b> (organs of perception). In anatomy,
        every sense except smell is relayed through the <b>thalamus</b>; all of them reach the <b>limbic system</b>
        (amygdala and hippocampus), which adds emotion and memory: the reactive mind of Manomaya.</p>
      <p>Smell is special: the olfactory bulb connects to the limbic system directly, which is why smells trigger memories so strongly.</p>
      <ul class="ay-dl">${SENSES.map((x) => `<li><i style="--c:${x.color}"></i><div><b>${esc(x.name)}</b><small>${esc(x.path)}</small></div></li>`).join("")}</ul>
    </div>
    ${photo("limbic-system.png", "Labelled cut-away of the brain showing the limbic system: thalamus, hippocampus, amygdala and cingulate gyrus",
      "The limbic system, where the senses meet emotion and memory. Note the amygdala and the thalamic nuclei.",
      credit("BruceBlaus (Blausen Medical)", "CC BY 3.0", "Blausen_0614_LimbicSystem.png"))}
  </section>`;
}

export const LEARN_TOPICS = [
  ["pranayama", "Pranayama & chakras"],
  ["dosha", "Dosha body types"],
  ["kosha", "Pancha Kosha"],
];
export function renderLearn(topic) {
  const body = topic === "dosha" ? dosha() : topic === "kosha" ? kosha() : pranayama();
  return `<article class="ay-learn">${body}</article>`;
}
