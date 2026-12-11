import type { ReactNode } from 'react';
import Link from '../components/Link';

function Role({
  title,
  dates,
  children,
}: {
  title: string;
  dates: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 mobile:flex-col">
        <h4 className="font-medium">{title}</h4>
        <span className="font-mono text-xs leading-[1.8] text-site-text-dim">{dates}</span>
      </div>
      <ul className="mt-2 list-disc space-y-2 pl-5 marker:text-site-accent-dim">
        {children}
      </ul>
    </div>
  );
}

export default function CvPage() {
  return (
    <article className="wrap-anywhere [&_h3]:mt-7 [&_h3]:font-semibold">
      <header>
        <h1>Mohamed Chiboub</h1>
        <p className="mt-1 text-sm text-site-text-dim">AI Engineer</p>
        <p className="mt-5">
          I develop Medius Copilot and the platform our teams use to build AI
          agents for customers. I help set company-wide standards for how
          engineers prepare their repositories for coding agents. I’ve also
          used LLMs to automate a large-scale code migration from Boo to
          JavaScript.
        </p>
      </header>

      <h2>Experience</h2>
      <h3>Medius</h3>
      <Role title="Software Engineer" dates="Jul 2024 – Present">
        <li>
          Helped design Medius’s infrastructure-as-code strategy for internal
          AI model deployments. Built a Terraform workflow that lets teams
          deploy models in Azure AI Foundry through pull requests, replacing
          manual setup for each application.
        </li>
        <li>
          Shaped Medius’s strategy for coding agents by co-developing
          company-wide checks that help teams assess and improve repository
          readiness.
        </li>
        <li>
          Developed an editor that lets users generate business rules with
          Medius Copilot and refine them by hand.
        </li>
        <li>
          Built an LLM pipeline to migrate business rules from Boo to
          JavaScript. Ran both versions in parallel and compared their
          outputs to catch changes in behaviour before rollout.
        </li>
        <li>
          Contributed to a shared platform that lets product teams build
          customer-facing AI agents.
        </li>
        <li>
          Shipped a feature in Medius Copilot for APA that uses an LLM to
          explain TF-IDF results in plain language.
        </li>
        <li>
          Migrated document validation rules from .NET Framework to .NET Core.
        </li>
        <li>
          Built the first version of
          {' '}
          <Link href="https://www.medius.com/solutions/expense/medius-copilot-for-expense/">
            Medius Copilot for Expense
          </Link>
          , an AI assistant that answers employees’ questions about company
          spending policies.
        </li>
      </Role>

      <h3>CoaChess</h3>
      <Role title="Front-end Lead Engineer" dates="Nov 2023 – Jun 2024">
        <li>
          Led front-end development of a mobile-first chess coaching platform
          and delivered it on schedule.
        </li>
        <li>
          Embedded a reusable React chessboard in Angular while keeping the
          game logic independent of both frameworks.
        </li>
        <li>
          Upgraded the application to Angular 17, standardised component
          patterns and added automated checks to every pull request.
        </li>
      </Role>

      <h3>Expensya</h3>
      <Role title="Software Engineer" dates="Aug 2022 – Nov 2023">
        <li>
          Led the design and release of version 2 of Expensya for Microsoft Teams.
        </li>
        <li>
          Automated public API releases with a CI/CD pipeline, removing
          manual deployment steps linked to production errors.
        </li>
        <li>Implemented multi-factor authentication across the platform.</li>
      </Role>
      <Role title="Software Engineering Intern" dates="Feb 2022 – Jul 2022">
        <li>
          Built the REST APIs for the BNP Paribas integration, which brought
          more than 100 new clients to Expensya.
        </li>
        <li>Shipped the first version of Expensya for Microsoft Teams.</li>
      </Role>
      <Role title="Part-time Software Engineer" dates="Sep 2021 – Jan 2022">
        <li>
          Maintained the public APIs and expanded unit, integration and
          end-to-end test coverage. Coordinated daily releases.
        </li>
      </Role>
      <Role title="Software Developer Intern" dates="Jul 2021 – Aug 2021">
        <li>
          Developed and shipped Expensya’s Zapier connector so users could
          automate recurring expense tasks.
        </li>
      </Role>

      <h3>SFM Technologies</h3>
      <Role title="Software Developer Intern" dates="Jan 2019 – Jun 2019">
        <li>
          Built a multichannel messaging platform that controlled SIM-box
          modems through AT commands.
        </li>
      </Role>

      <h3>Peek Square</h3>
      <Role title="Front-end Developer Intern" dates="May 2018 – Sep 2018">
        <li>
          Developed the front end of RMS Solution, a presentation platform
          for the medical industry.
        </li>
      </Role>

      <h2>Technical skills</h2>
      <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-3 mobile:block mobile:[&_dd]:mb-3 [&_dt]:text-site-text-dim">
        <dt>Applied AI</dt>
        <dd>
          AI agents, agentic workflows, RAG, MCP, tool calling, LLM evaluation
          and XAI
        </dd>
        <dt>LLMOps</dt>
        <dd>Automated model deployment with Terraform, Azure AI Foundry and Azure OpenAI</dd>
        <dt>Infrastructure</dt>
        <dd>Azure, AWS, Docker, GitHub Actions and Azure DevOps</dd>
        <dt>Programming</dt>
        <dd>C#, TypeScript, JavaScript, Python, SQL and Bash</dd>
        <dt>Back end</dt>
        <dd>.NET, Node.js, Express, REST APIs, SQL Server and PostgreSQL</dd>
        <dt>Front end</dt>
        <dd>Angular, React, Tailwind CSS, HTML and CSS</dd>
      </dl>

      <h2>Education</h2>
      <ul className="space-y-3">
        <li>
          Engineering Degree in Telecommunications
          <p className="text-sm text-site-text-dim">
            Sup’Com, Tunis · 2019 – 2022
          </p>
        </li>
        <li>
          Bachelor’s Degree in Computer Science
          <p className="text-sm text-site-text-dim">
            ISTIC Borj Cedria, Tunis · 2016 – 2019
          </p>
        </li>
      </ul>

      <h2>Languages</h2>
      <p>
        Arabic (native), English (fluent, TOEIC 985/990), French (fluent)
        and German (basic).
      </p>

      <h2>Awards</h2>
      <ul className="list-disc space-y-2 pl-5 marker:text-site-accent-dim">
        <li>Finalist, ACM Arab Collegiate Programming Championship, 2021</li>
        <li>First place, Sup’Com Cybersecurity CTF, Winter 2020</li>
        <li>First place, FST Competitive Programming Hackathon</li>
      </ul>
    </article>
  );
}
