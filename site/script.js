/* criETiva · Puzzle Circuits — site de apresentação
 * Português no HTML, inglês neste dicionário: data-i troca o conteúdo, data-ia troca o alt ou o aria-label.
 * Também abre e fecha o menu em ecrãs estreitos e marca no menu a secção que está a ser lida. */
(function () {
  'use strict';

  const EN = {
    'skip': 'Skip to content',
    'brand': 'criETiva, home',
    'nav.label': 'Sections',
    'nav.como': 'How it works',
    'nav.kits': 'Kits',
    'nav.blocos': 'The blocks',
    'nav.prog': 'Programming',
    'nav.exp': 'Try it',
    'nav.proj': 'Project',
    'nav.equipa': 'Team',
    'nav.contacto': 'Contact',
    'nav.menu': 'Menu',

    'hero.h': 'Real circuits, built like a puzzle.',
    'hero.lead': 'Puzzle Circuits is an educational electronics kit: 40&nbsp;mm blocks, each with one component, that connect through magnetic connectors on any face. No soldering, no loose wires and no breadboard.',
    'hero.cta1': 'Try it online',
    'hero.cta2': 'See the kits',
    'hero.by': 'A project by criETiva, a company of Electrical Engineering students at the University of Aveiro.',
    'hero.fig': 'Circuit 7: the microcontroller blinks three LEDs.',
    'hero.alt': 'Illustration of a circuit built with blocks: battery block, microcontroller block, three resistors and three lit LEDs (green, yellow and red).',

    'facts.label': 'In numbers',
    'facts.1': 'Each block measures 40&nbsp;×&nbsp;40&nbsp;×&nbsp;20&nbsp;mm and holds a single component.',
    'facts.2h': '2&nbsp;pins',
    'facts.2': 'Genderless magnetic connectors: any face connects to any face.',
    'facts.3': 'Battery block rechargeable over USB-C, with the current limited to about 0.5&nbsp;A.',
    'facts.4h': '4&nbsp;kits',
    'facts.4': 'From primary to secondary school, for ages 6 to 18.',

    'como.h': 'Snap it, see it work, understand why.',
    'como.p': 'Students build real circuits by placing blocks side by side. For the teacher, there are no wires to prepare and no extra material to buy.',
    'como.1a': 'Two blocks, a resistor and an LED, moving towards each other; on the side of one of them is the connector with two gold pins.',
    'como.1h': 'Snap',
    'como.1p': 'The magnetic pogo connectors pull the blocks together and make the connection. They are genderless: any face connects to any face, in any of the four orientations.',
    'como.2a': 'Closed circuit with the battery block and a lit red LED.',
    'como.2h': 'See it work',
    'como.2p': 'The battery block powers the circuit at 5&nbsp;V. If there is a short circuit, it cuts the current and switches back on by itself.',
    'como.3a': 'LED block with the symbol on its top face and, next to it, the QR code on its base.',
    'como.3h': 'Understand',
    'como.3p': 'Each block has its symbol, value and polarity embossed on the top face, and a QR code on the base that opens a short page about the component, in Portuguese and English.',

    'kits.h': 'Four kits, from primary to secondary school',
    'kits.p': 'Each kit adds blocks to the previous one, from first circuits to programming a microcontroller. The contents of each kit are still being checked against the school curriculum.',
    'kits.1a': 'Kit 1 blocks: battery, red and green LEDs, switch, push button, buzzer and five wire blocks.',
    'kits.1h': 'Grades 1–4',
    'kits.1g': 'Ages 6 to 10',
    'kits.1p': 'Battery, wires (straight, L, T, cross and crossover), switch, push button, red and green LEDs and buzzer.',
    'kits.1l': 'Opening and closing a circuit, lighting an LED, making a sound.',
    'kits.2a': 'Kit 2 blocks: 220 Ω, 1 kΩ, 4.7 kΩ and 10 kΩ resistors, potentiometer and LDR.',
    'kits.2h': 'Grades 5–6',
    'kits.2g': 'Ages 10 to 12',
    'kits.2p': '220&nbsp;Ω, 1&nbsp;kΩ, 4.7&nbsp;kΩ and 10&nbsp;kΩ resistors, a 10&nbsp;kΩ potentiometer and a light sensor (LDR).',
    'kits.2l': 'Controlling current and brightness, reacting to light.',
    'kits.3a': 'Kit 3 blocks: microcontroller block, capacitor, diodes, Zener diode and NPN transistor.',
    'kits.3h': 'Grades 7–9',
    'kits.3g': 'Ages 12 to 15',
    'kits.3p': '470&nbsp;µF capacitor, 1N4007 and 1N4148 diodes, 3.3&nbsp;V Zener diode, BC547 NPN transistor and the microcontroller block.',
    'kits.3l': 'Storing energy, using the transistor as a switch and programming with blocks.',
    'kits.4c': '// Night light: LDR on A0, LED on D7',
    'kits.4h': 'Grades 10–12',
    'kits.4g': 'Ages 15 to 18',
    'kits.4p': 'Sensor blocks (the list is being defined) and programming the microcontroller in C.',
    'kits.4l': 'Reading sensors and writing text-based programs.',

    'blocos.alt': 'LED block in perspective, with its 40 × 40 × 20 mm dimensions and three numbered markers: top face, side connector and base.',
    'blocos.h': 'One component per block, one grid for all',
    'blocos.1': 'Symbol, value and polarity embossed on the top face.',
    'blocos.2': 'One genderless 2-pin magnetic pogo connector per terminal.',
    'blocos.3': 'On the base, the QR code with the component’s page. The case, 3D-printed in PLA, closes with two M3 screws and only opens with a hex key.',
    'spec.h': 'Specifications',
    'spec.dim': 'Dimensions',
    'spec.dimv': '40&nbsp;×&nbsp;40&nbsp;×&nbsp;20&nbsp;mm. The battery block takes 2&nbsp;×&nbsp;1 grid squares (80&nbsp;×&nbsp;40&nbsp;mm) and the microcontroller block 2&nbsp;×&nbsp;2 (80&nbsp;×&nbsp;80&nbsp;mm).',
    'spec.con': 'Connection',
    'spec.conv': '2-pin magnetic pogo connectors with a 2.54&nbsp;mm pitch, one per terminal; the two pins of each connector are tied together.',
    'spec.ten': 'Voltage',
    'spec.tenv': 'At most 5.5&nbsp;V between terminals, across the whole kit.',
    'spec.bat': 'Battery block',
    'spec.batv': '950&nbsp;mAh Li-Po cell, charged over USB-C. 5&nbsp;V output with current limiting at 0.494&nbsp;A and automatic restart after 0.39&nbsp;s.',
    'spec.mcu': 'Microcontroller block',
    'spec.mcuv': 'ATmega328P (the one in the Arduino Uno R3), at 16&nbsp;MHz and 5&nbsp;V. Six pins for the circuit (D2, D7, D8, D9, D10 and A0), each with 220&nbsp;Ω in series.',
    'spec.prog': 'Programming',
    'spec.progv': 'In the browser (Chrome or Edge), over USB, with nothing to install and no data sent to servers.',
    'spec.note': 'Design values from the kit specification, still to be confirmed in tests.',

    'prog.h': 'Program with blocks or in C',
    'prog.p': 'With Kit&nbsp;3, students program with blocks: drag, snap and watch the circuit work, with the C code the blocks generate shown alongside. With Kit&nbsp;4, they write the program directly in C. The editor runs in the browser, tests the program on a test board and sends it to the microcontroller block over USB.',
    'prog.c1': 'Blocks or C',
    'prog.c1p': 'the same program',
    'prog.c2p': 'compiled in the browser',
    'prog.c3p': 'Web Serial, 57,600&nbsp;baud',
    'prog.c4': 'MCU block',
    'prog.c4p': 'virtual machine on the ATmega328P',
    'prog.status': 'The block firmware is written and compiles for the ATmega328P. The next step is to test it on the real block.',
    'prog.cta': 'Open the editor',
    'prog.alt': 'The “Blink an LED” program in blocks and in C, as it appears in the editor.',

    'exp.h': 'Try it before you have the kit',
    'exp.p': 'The Bancada and the editor run in a computer’s browser, with nothing to install. Use them to prepare a lesson, test an idea or keep going at home.',
    'exp.1a': 'The Bancada criETiva with Circuit 7 running: battery block, microcontroller and three LEDs, with the voltages on the wires.',
    'exp.1h': 'Bancada criETiva (circuit bench)',
    'exp.1p': 'Circuit simulator with the kit’s blocks. It shows voltages and currents, lights the LEDs and includes the battery block with current limiting and the microcontroller block.',
    'exp.1go': 'Open the Bancada',
    'exp.2a': 'The MCU block editor with a block program, the test board and the serial monitor.',
    'exp.2h': 'MCU block editor',
    'exp.2p': 'Block programming (Kit&nbsp;3) and C (Kit&nbsp;4), with a test board and serial monitor. The program also runs on the Bancada’s microcontroller. The editor is in Portuguese.',
    'exp.2go': 'Open the editor',
    'exp.note': 'The simulators use the kit’s design values, still to be confirmed in tests. Sending programs over USB requires Chrome or Edge.',

    'circ.h': 'Circuits to build',
    'circ.p': 'Some of the Bancada’s example circuits, drawn with the kit’s blocks. Each one opens in the Bancada, ready to simulate.',
    'circ.n1': 'Circuit 1', 'circ.1': 'Switch and LED',
    'circ.n2': 'Circuit 2', 'circ.2': 'Potentiometer controls the brightness',
    'circ.n5': 'Circuit 5', 'circ.5': 'Night light with an LDR',
    'circ.n6': 'Circuit 6', 'circ.6': 'Timed LED',
    'circ.n9': 'Circuit 9', 'circ.9': 'Drawer alarm',
    'circ.n11': 'Circuit 11', 'circ.11': 'Traffic light with a pedestrian button',
    'circ.go': 'Open in the Bancada',

    'proj.h': 'Where we are',
    'proj.p': 'Puzzle Circuits is being developed throughout the 2026/27 school year, in the Electrical Engineering Project course. This page follows each stage.',
    'tl.1d': '18 Sep 2026',
    'tl.1h': 'Kick-off',
    'tl.1p': 'Company founded and product chosen: educational electronics kits.',
    'tl.2d': '13–16 Oct 2026',
    'tl.2h': 'Proposal',
    'tl.2p': 'Competitor study, product portfolio, planning and risks.',
    'tl.3d': '10–13 Nov 2026',
    'tl.3h': 'Specifications',
    'tl.3p': 'Requirements, block architecture, battery and microcontroller blocks, test plan and bill of materials.',
    'tl.4d': 'Dec 2026',
    'tl.4h': 'Design and first prototypes',
    'tl.4p': 'Printed circuit boards for the battery and microcontroller blocks, magnetic connector tests, 3D-printed enclosures, simulator, program editor and microcontroller block firmware.',
    'tl.5d': '2nd semester',
    'tl.5h': 'Tests and schools',
    'tl.5p': 'Block tests, programs sent from the editor to the real block and trials with classes in schools.',

    'team.h': 'Team',
    'team.p': 'criETiva is the company of class TP2 of the Electrical Engineering Project course (DETI, University of Aveiro), supervised by Prof.&nbsp;Paulo P. Monteiro.',
    'team.g0': 'Technical direction',
    'team.g0p': 'Integration, block connection system and simulator.',
    'team.g3': 'Marketing and communication',
    'team.g3p': 'Block visual design and website.',
    'team.g1': 'Team 1',
    'team.coord': 'coordinator',
    'team.g1p': 'Passive blocks, battery block, enclosures and teaching materials.',
    'team.g2': 'Team 2',
    'team.coord2': 'coordinator',
    'team.g2p': 'Active blocks, microcontroller block, firmware and block editor.',

    'contact.h': 'Would you like to try Puzzle Circuits with a class?',
    'contact.p': 'Are you a teacher, or do you represent a school, and would like to test the kits with your students? Get in touch.',

    'foot.p': 'Puzzle Circuits is an academic project of the Electrical Engineering Project course, DETI, University of Aveiro, 2026/27.',
    'foot.tools': 'Tools',
    'foot.t': 'Try it',
    'foot.ed': 'MCU block editor',
    'foot.gh': 'Code on GitHub',
    'foot.c': 'Contact',
    'foot.ua': 'DETI · University of Aveiro'
  };

  const root = document.documentElement;
  const $$ = s => Array.from(document.querySelectorAll(s));
  const attrOf = e => (e.tagName === 'IMG' ? 'alt' : 'aria-label');

  /* ---------------------------------------------------------------- língua */
  const PT = {}, PTA = {};
  $$('[data-i]').forEach(e => { PT[e.dataset.i] = e.innerHTML; });
  $$('[data-ia]').forEach(e => { PTA[e.dataset.ia] = e.getAttribute(attrOf(e)); });

  const langBtn = document.getElementById('lang');
  function setLang(l) {
    const en = l === 'en';
    root.lang = en ? 'en' : 'pt';
    $$('[data-i]').forEach(e => {
      const v = en ? EN[e.dataset.i] : PT[e.dataset.i];
      if (v !== undefined && e.innerHTML !== v) e.innerHTML = v;
    });
    $$('[data-ia]').forEach(e => {
      const v = en ? EN[e.dataset.ia] : PTA[e.dataset.ia];
      if (v !== undefined && v !== null) e.setAttribute(attrOf(e), v);
    });
    if (langBtn) {
      langBtn.textContent = en ? 'PT' : 'EN';
      langBtn.lang = en ? 'pt' : 'en';
      langBtn.setAttribute('aria-label', en ? 'Mudar a língua para português' : 'Change language to English');
    }
    try { localStorage.setItem('lang', root.lang); } catch (_) {}
  }
  if (langBtn) langBtn.addEventListener('click', () => setLang(root.lang === 'pt' ? 'en' : 'pt'));
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch (_) {}
  const browserPT = (navigator.languages || [navigator.language || 'pt']).some(l => /^pt\b/i.test(l));
  if (saved === 'en' || (!saved && !browserPT)) setLang('en');

  /* ---------------------------------------------------------------- menu em ecrãs estreitos */
  const top = document.querySelector('.top'), menuBtn = document.getElementById('menu-btn'), menu = document.getElementById('menu');
  function setMenu(open) {
    top.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  }
  if (top && menuBtn && menu) {
    menuBtn.addEventListener('click', () => setMenu(!top.classList.contains('open')));
    menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && top.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
    });
    document.addEventListener('click', e => { if (top.classList.contains('open') && !top.contains(e.target)) setMenu(false); });
    window.matchMedia('(min-width: 1081px)').addEventListener('change', m => { if (m.matches) setMenu(false); });
  }

  /* ---------------------------------------------------------------- cabeçalho e secção atual */
  const onScroll = () => top && top.classList.toggle('scrolled', window.scrollY > 4);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if ('IntersectionObserver' in window && menu) {
    const links = new Map();
    menu.querySelectorAll('a[href^="#"]:not(.btn)').forEach(a => {
      const s = document.getElementById(a.getAttribute('href').slice(1));
      if (s) links.set(s, a);
    });
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        const a = links.get(en.target);
        if (a) a.classList.toggle('on', en.isIntersecting);
      });
    }, { rootMargin: '-45% 0px -54% 0px' });
    links.forEach((_, s) => io.observe(s));
  }
})();
