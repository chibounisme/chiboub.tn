import { prologue } from './camera.ts';

export interface Shot {
  heading: string;
  hero: string;
  lines: string[];
}

export interface Chapter {
  start: number;
  shots: Shot[];
  text: string;
}

function shot(heading: string, hero: string, ...lines: string[]): Shot {
  return { heading, hero, lines };
}

function words(node: Element) {
  return [...node.childNodes].map((n) => (n.nodeName === 'P' ? ' ' : '') + n.textContent).join('').trim().replace(/\s+/g, ' ');
}

export function story(article: Element): Chapter[] {
  const companies = [...article.querySelectorAll('h3')].map(words);
  const roles = [...article.querySelectorAll('h4')].map((node) => ({
    title: words(node), dates: words(node.nextElementSibling!),
  }));
  const [medius, chess, expensya, sfm, peek] = companies;
  const headings = [...article.querySelectorAll('h2')].map(words);
  const [, skills, education, , awards] = headings;
  const degrees = [...article.querySelectorAll('h2 + ul li p')].map(words);
  const titles = [...article.querySelectorAll('dt')].map(words);
  const honours = [...article.querySelectorAll(':scope > ul:last-child li')].map((li) => words(li).split(', '));
  const source = Array.from({ length: 8 }, () => [] as string[]);
  let section = 0;
  let employer = -1;
  for (const el of article.children) {
    if (el.matches('h2')) section = [0, 5, 6, 6, 7][headings.indexOf(words(el))]!;
    if (el.matches('h3')) section = [0, 2, 3, 4, 4][++employer]!;
    const entries = el.querySelectorAll('h1,h4,span,li,dt,dd,header p');
    if (!entries.length) source[section]!.push(words(el));
    for (const entry of entries) {
      const text = words(entry);
      const engineering = section === 0 && /Terraform|business rules|document validation/.test(text);
      source[engineering ? 1 : section]!.push(text);
    }
  }

  const credit = (i: number) => roles[i]!.title + '  ·  ' + roles[i]!.dates.replace(/[A-Z][a-z]{2} (?=\d{4})/g, '');

  const scenes = [
    [
      shot(credit(0), medius!, 'I help teams build AI agents for customers.'),
      shot('Company-wide readiness checks', 'Coding agents', 'Can an agent work in this codebase?'),
      shot('Medius Copilot for APA', 'Why?', 'I used an LLM to explain TF-IDF results.'),
      shot('My first project at Medius', 'Copilot for Expense', 'I built the first version to answer', 'questions about spending policies.'),
    ],
    [
      shot('Business rules  ·  LLM migration', 'Boo → JavaScript', 'I ran both versions side by side', 'to catch changes in behaviour.'),
      shot('Medius Copilot', 'Rule editor', 'Describe a rule. Edit what Copilot writes.'),
      shot('Document validation', '.NET Core', 'I moved the rules from .NET Framework.'),
      shot('Azure AI Foundry', 'Terraform', 'Teams can deploy a model with a pull request.'),
    ],
    [
      shot(credit(1), chess!, 'Before business rules, there were chess moves.'),
      shot('React × Angular', 'One board', 'A React chessboard inside Angular.', 'The rules lived outside both.'),
      shot('Mobile chess coaching', 'Angular 17', 'I added checks to every pull request.'),
    ],
    [
      shot(credit(2), expensya!, 'I led the release of v2 for Microsoft Teams.'),
      shot('BNP Paribas integration  ·  2022', '100+', 'new clients for Expensya', 'I built the APIs during my internship.'),
      shot(credit(4), 'Public APIs', 'I expanded test coverage', 'and coordinated daily releases.'),
      shot('Internship  ·  2021', 'Zapier', 'I built and shipped Expensya’s connector.'),
    ],
    [
      shot(roles[6]!.dates, sfm!, 'I built a multichannel messaging platform.'),
      shot('SIM-box modems', 'AT commands', 'A few characters could send a message.'),
      shot('Internship  ·  ' + roles[7]!.dates, peek!, 'I built the interface for RMS Solution,', 'a tool for medical presentations.'),
    ],
    [
      shot(skills!, titles[0]!, 'Agents  ·  RAG  ·  MCP  ·  XAI', 'Agentic workflows  ·  LLM evaluation'),
      shot(titles[2]!, titles[1]!, 'Azure OpenAI  ·  Terraform  ·  Docker  ·  AWS'),
      shot(titles[3]!, 'C# + TypeScript', 'JavaScript  ·  Python  ·  SQL  ·  Bash'),
      shot('Front end & back end', '.NET + Node.js', 'React  ·  Angular  ·  REST  ·  PostgreSQL'),
    ],
    [
      shot(education! + '  ·  Tunis  ·  2019 – 2022', degrees[0]!.split(',')[0]!, 'Engineering degree in telecommunications'),
      shot('Tunis  ·  2016 – 2019', degrees[1]!.split(',')[0]!, 'Bachelor’s degree in computer science'),
      shot('My first language', 'Arabic', 'Fluent French  ·  Basic German'),
      shot('Fluent English', '985 / 990', 'TOEIC score'),
    ],
    [
      shot(awards! + '  ·  ACM  ·  2021', honours[0]![0]!, 'Arab Collegiate Programming Championship'),
      shot(honours[1]![2]!, 'Sup’Com CTF', honours[1]![0]! + ' in cybersecurity'),
      shot('FST', honours[2]![0]!, 'Competitive Programming Hackathon'),
    ],
  ];

  let start = prologue;
  return scenes.map((shots, index) => {
    const chapter = { start, shots, text: source[index]!.join('   ·   ') };
    start += shots.length * 4;
    return chapter;
  });
}
