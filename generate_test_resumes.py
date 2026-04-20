"""
Generates 10 test resume PDFs + 3 JD text files into the testresumes/ folder.
Run from the Qualifyd root: python generate_test_resumes.py
"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, HRFlowable
from reportlab.lib.enums import TA_LEFT, TA_CENTER

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "testresumes")
os.makedirs(OUTPUT_DIR, exist_ok=True)

# ── Style helpers ─────────────────────────────────────────────────────────────

def build_styles():
    base = getSampleStyleSheet()
    styles = {
        "name": ParagraphStyle("name", fontSize=16, fontName="Helvetica-Bold",
                               spaceAfter=2, textColor=colors.HexColor("#1a1a2e")),
        "title": ParagraphStyle("title", fontSize=11, fontName="Helvetica",
                                spaceAfter=6, textColor=colors.HexColor("#4a4a6a")),
        "section": ParagraphStyle("section", fontSize=10, fontName="Helvetica-Bold",
                                  spaceBefore=10, spaceAfter=3,
                                  textColor=colors.HexColor("#1a1a2e"),
                                  borderPadding=(0, 0, 2, 0)),
        "body": ParagraphStyle("body", fontSize=9, fontName="Helvetica",
                               spaceAfter=4, leading=14,
                               textColor=colors.HexColor("#333333")),
        "bullet": ParagraphStyle("bullet", fontSize=9, fontName="Helvetica",
                                 spaceAfter=3, leading=13, leftIndent=12,
                                 textColor=colors.HexColor("#333333"),
                                 bulletIndent=4),
        "contact": ParagraphStyle("contact", fontSize=8, fontName="Helvetica",
                                  spaceAfter=8, textColor=colors.HexColor("#666666"),
                                  alignment=TA_CENTER),
    }
    return styles


def make_pdf(filename: str, name: str, title: str, contact: str,
             summary: str, experience: list[tuple[str, str, list[str]]],
             skills: list[str], education: str = "") -> None:
    path = os.path.join(OUTPUT_DIR, filename)
    doc = SimpleDocTemplate(path, pagesize=A4,
                            leftMargin=18*mm, rightMargin=18*mm,
                            topMargin=16*mm, bottomMargin=16*mm)
    s = build_styles()
    story = []

    # Header
    story.append(Paragraph(name, s["name"]))
    story.append(Paragraph(title, s["title"]))
    story.append(Paragraph(contact, s["contact"]))
    story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#cccccc")))
    story.append(Spacer(1, 4))

    # Summary
    if summary:
        story.append(Paragraph("PROFESSIONAL SUMMARY", s["section"]))
        story.append(Paragraph(summary, s["body"]))

    # Experience
    story.append(Paragraph("EXPERIENCE", s["section"]))
    for (role, company_dates, bullets) in experience:
        story.append(Paragraph(f"<b>{role}</b> — {company_dates}", s["body"]))
        for b in bullets:
            story.append(Paragraph(f"• {b}", s["bullet"]))
        story.append(Spacer(1, 3))

    # Skills
    story.append(Paragraph("SKILLS", s["section"]))
    story.append(Paragraph(", ".join(skills), s["body"]))

    # Education
    if education:
        story.append(Paragraph("EDUCATION", s["section"]))
        story.append(Paragraph(education, s["body"]))

    doc.build(story)
    print(f"  ✓ {filename}")


# ── Candidate 1: Perfect Cloud Match ─────────────────────────────────────────

make_pdf(
    filename="01_Alex_Chen_CloudEngineer.pdf",
    name="Alex Chen",
    title="Senior DevOps / Cloud Engineer",
    contact="alex.chen@email.com  |  linkedin.com/in/alexchen  |  github.com/alexchen-devops",
    summary="Senior DevOps engineer with 7+ years architecting and operating large-scale AWS infrastructure. Expert in Kubernetes orchestration, Terraform IaC, and Go microservices.",
    experience=[
        ("Senior Cloud Infrastructure Engineer", "Stripe, 2020–Present", [
            "Architected a multi-region active-active deployment strategy on AWS (EC2, RDS, S3, Route53) serving 99.99% uptime SLA.",
            "Managed production Kubernetes clusters scaling to 500+ nodes using EKS; authored custom Helm charts for 30+ services.",
            "Wrote extensive Terraform modules to automate infrastructure provisioning, reducing environment spin-up from 4 hours to 8 minutes.",
            "Developed backend microservices in Go for internal tooling, integrated into CI/CD pipelines via GitHub Actions.",
            "Built Docker containerization strategy and pushed team to adopt multi-stage builds, reducing image sizes by 60%.",
        ]),
        ("DevOps Engineer", "Cloudflare, 2017–2020", [
            "Maintained Jenkins-based CI/CD pipelines for a 200+ engineer org.",
            "Migrated on-premise workloads to AWS; provisioned EC2 auto-scaling groups and RDS clusters.",
            "Implemented monitoring with Prometheus and Grafana across Kubernetes namespaces.",
        ]),
    ],
    skills=["AWS (EC2, S3, RDS, EKS, Route53)", "Kubernetes", "Docker", "Terraform", "Go", "Python",
            "GitHub Actions", "Jenkins", "CI/CD", "Helm", "Prometheus", "Grafana", "Linux"],
    education="B.S. Computer Engineering, UC San Diego, 2017",
)

# ── Candidate 2: Latent Cloud Candidate ──────────────────────────────────────

make_pdf(
    filename="02_Priya_Nair_BackendDev.pdf",
    name="Priya Nair",
    title="Backend Developer",
    contact="priya.nair@gmail.com  |  github.com/priya-builds",
    summary="Backend developer with 4 years of experience building scalable Python APIs and deploying cloud-hosted services. Strong automation and infrastructure mindset.",
    experience=[
        ("Backend Developer", "FinTech Startup, 2021–Present", [
            "Built scalable REST APIs in Python (Django, FastAPI) handling 10k req/s in production.",
            "Deployed containerized applications to cloud servers using Docker Compose and managed load balancing via NGINX.",
            "Automated server setup and patching using Bash configuration scripts, reducing manual ops work by 70%.",
            "Automated testing and deployment workflows, cutting release cycle from 2 weeks to 3 days.",
            "Managed cloud-hosted PostgreSQL databases and tuned queries for performance.",
        ]),
        ("Junior Developer", "Web Agency, 2019–2021", [
            "Wrote Python scripts for data processing and file transformation tasks.",
            "Managed Linux VPS instances for client websites, configured firewall rules and SSL certificates.",
            "Used networking fundamentals to debug connectivity issues between microservices.",
        ]),
    ],
    skills=["Python", "FastAPI", "Django", "Linux", "Bash", "Networking",
            "REST APIs", "Docker", "PostgreSQL", "NGINX", "Git"],
    education="B.E. Information Technology, Anna University, 2019",
)

# ── Candidate 3: Perfect AI Match ────────────────────────────────────────────

make_pdf(
    filename="03_Jordan_Lee_MLScientist.pdf",
    name="Jordan Lee",
    title="Machine Learning Scientist",
    contact="jordan.lee@researchlab.ai  |  github.com/jordan-ml  |  linkedin.com/in/jordanlee-ml",
    summary="ML Scientist with 5 years building production NLP and retrieval systems. Deep expertise in PyTorch, LLM-powered pipelines, and vector databases.",
    experience=[
        ("Machine Learning Scientist", "Anthropic Research Partner, 2022–Present", [
            "Developed NLP models using PyTorch to analyze customer sentiment across 50M+ reviews; achieved 94% F1.",
            "Built a semantic search engine using Llama-3 with ChromaDB as the vector store for document retrieval over 10M chunks.",
            "Designed and productionized RAG pipelines for enterprise document Q&A, reducing hallucination rate by 38%.",
            "Wrote complex SQL queries and Python ETL pipelines to clean and version training datasets.",
            "Implemented model evaluation harnesses using TensorFlow and ONNX for cross-framework benchmarking.",
        ]),
        ("Data Scientist", "Healthcare Analytics Co., 2020–2022", [
            "Built deep learning classification models in PyTorch for medical image analysis.",
            "Maintained SQL data pipelines feeding nightly model retraining jobs.",
            "Integrated vector database (Pinecone) for patient record similarity search.",
        ]),
    ],
    skills=["Python", "PyTorch", "TensorFlow", "LLMs", "RAG Pipelines",
            "ChromaDB", "Pinecone", "Vector Databases", "SQL", "Data Engineering",
            "HuggingFace", "LangChain", "ONNX", "Pandas", "NumPy"],
    education="M.S. Computer Science (Machine Learning), Stanford University, 2020",
)

# ── Candidate 4: Transferable AI Pivot ───────────────────────────────────────

make_pdf(
    filename="04_Sarah_Okonkwo_DataAnalyst.pdf",
    name="Sarah Okonkwo",
    title="Senior Data Analyst",
    contact="sarah.okonkwo@datainsights.com  |  linkedin.com/in/sarah-okonkwo",
    summary="Data analyst with 5 years turning raw data into business decisions. Strong Python and SQL foundation; transitioning toward ML engineering.",
    experience=[
        ("Senior Data Analyst", "Retail Corp, 2021–Present", [
            "Created predictive models using scikit-learn to forecast quarterly sales; reduced forecast error by 22%.",
            "Cleaned and transformed massive tabular datasets (100M+ rows) using Pandas and NumPy.",
            "Built interactive executive dashboards in Tableau connected to Redshift data warehouses.",
            "Wrote advanced SQL (CTEs, window functions) to query data warehouses for stakeholder reports.",
            "Collaborated with engineering to design data pipeline schemas and ETL jobs.",
        ]),
        ("Data Analyst", "Insurance Startup, 2019–2021", [
            "Analyzed claims datasets using Python and Excel to identify fraud patterns.",
            "Automated monthly reporting with Python scripts, saving 15 hours/week.",
            "Built statistical models for risk scoring using regression and decision trees.",
        ]),
    ],
    skills=["Python", "Pandas", "NumPy", "scikit-learn", "SQL", "Tableau",
            "Redshift", "Statistics", "Excel", "Data Visualization", "ETL"],
    education="B.S. Statistics, University of Lagos, 2019",
)

# ── Candidate 5: Pure Frontend ────────────────────────────────────────────────

make_pdf(
    filename="05_Marcus_Webb_FrontendDev.pdf",
    name="Marcus Webb",
    title="UI/UX Engineer — React & TypeScript Specialist",
    contact="marcus.webb@uxcraft.io  |  github.com/marcus-ux  |  portfolio: marcuswebb.dev",
    summary="Frontend engineer with 6 years specializing in React ecosystems, TypeScript, and design systems. Passionate about pixel-perfect UIs and performance optimization.",
    experience=[
        ("Senior Frontend Engineer", "SaaS Platform Co., 2021–Present", [
            "Led the migration of a 200k-user legacy SPA to Next.js with TypeScript, improving LCP by 55%.",
            "Designed and implemented a custom component library using Tailwind CSS; adopted by 5 product teams.",
            "Managed complex application state using Zustand for global state and React Query for server state.",
            "Integrated REST APIs and GraphQL endpoints; wrote OpenAPI-typed clients.",
            "Mentored 3 junior developers on React hooks, component composition, and accessibility.",
        ]),
        ("Frontend Developer", "Digital Agency, 2018–2021", [
            "Built responsive marketing sites and SPAs using React and CSS Modules.",
            "Introduced TypeScript to the team's workflow, eliminating a class of runtime errors.",
            "Implemented client-side routing and code splitting using React Router.",
        ]),
    ],
    skills=["React.js", "TypeScript", "Next.js", "Tailwind CSS", "Zustand",
            "React Query", "GraphQL", "REST APIs", "Figma", "Storybook",
            "Jest", "Webpack", "Vite", "HTML5", "CSS3"],
    education="B.A. Interaction Design, RISD, 2018",
)

# ── Candidate 6: Full-Stack Generalist (Low Depth) ───────────────────────────

make_pdf(
    filename="06_Tom_Richards_Generalist.pdf",
    name="Tom Richards",
    title="Software Engineer",
    contact="tom.richards@gmail.com  |  github.com/tomrichards",
    summary="Full-stack software engineer with 3 years of broad experience across frontend, backend, and cloud. Comfortable working across the stack but seeking deeper specialization.",
    experience=[
        ("Software Engineer", "Agency / Consulting, 2021–Present", [
            "Maintained a monolithic Django application for a logistics client, fixing bugs and adding CRUD endpoints.",
            "Fixed UI bugs in React components and added new pages following existing design patterns.",
            "Wrote basic Python/Django REST endpoints for admin dashboard features.",
            "Touched AWS S3 to upload and retrieve static assets for client websites.",
            "Familiar with Docker commands; ran docker-compose up for local development environments.",
        ]),
        ("Junior Developer", "Startup, 2020–2021", [
            "Built HTML/CSS landing pages and integrated simple JavaScript interactions.",
            "Used basic SQL queries for database reads in a Django project.",
        ]),
    ],
    skills=["React", "Python", "Django", "AWS", "Docker", "HTML/CSS",
            "JavaScript", "SQL", "Git", "REST APIs"],
    education="B.S. Information Systems, State University, 2020",
)

# ── Candidate 7: Academic Junior ─────────────────────────────────────────────

make_pdf(
    filename="07_Emma_Singh_CSGraduate.pdf",
    name="Emma Singh",
    title="CS Graduate | Aspiring Software Engineer",
    contact="emma.singh@university.edu  |  github.com/emmasingh-cs",
    summary="Recent computer science graduate with strong fundamentals in algorithms and data structures. Looking for a junior engineering role to grow into production systems.",
    experience=[
        ("CS Capstone Project", "University, 2024", [
            "Completed a senior capstone project building a real-time weather application.",
            "Used Python for data scraping from public weather APIs.",
            "Built the frontend using HTML and CSS; added basic JavaScript for interactivity.",
            "Read Kubernetes documentation as part of a DevOps elective but did not deploy to a cluster.",
            "Submitted project on GitHub with a README documenting setup instructions.",
        ]),
        ("Internship — IT Support", "Local Business, Summer 2023", [
            "Provided tier-1 technical support, troubleshooted hardware and software issues.",
            "Wrote basic Bash scripts to automate file cleanup tasks on Windows and Linux.",
        ]),
    ],
    skills=["Python", "HTML", "CSS", "C++", "Data Structures", "Algorithms",
            "Bash", "Git", "Linux (basic)", "SQL (basic)"],
    education="B.S. Computer Science, State University, 2024  |  GPA: 3.8",
)

# ── Candidate 8: Hidden Talent (Sysadmin → Cloud) ────────────────────────────

make_pdf(
    filename="08_Diego_Reyes_SysAdmin.pdf",
    name="Diego Reyes",
    title="Senior Systems Administrator",
    contact="diego.reyes@infraops.com  |  linkedin.com/in/diegoreyes-infra",
    summary="Experienced systems administrator with 8 years managing large-scale on-premise Linux infrastructure. Deep expertise in automation, networking, and reliability engineering.",
    experience=[
        ("Senior Systems Administrator", "Enterprise Corp, 2018–Present", [
            "Managed a fleet of 200+ on-premise Linux (RHEL) servers, maintaining 99.9% availability.",
            "Automated patching, deployment, and configuration management using Ansible playbooks.",
            "Handled disaster recovery planning and execution, including backup orchestration and failover testing.",
            "Managed network routing, VLANs, and firewall rules using Cisco and pfSense.",
            "Automated routine operations using Bash scripts, reducing manual intervention by 80%.",
        ]),
        ("Systems Administrator", "University IT Dept., 2016–2018", [
            "Administered Linux and Windows server fleets for academic departments.",
            "Implemented monitoring using Nagios for 150+ hosts.",
            "Maintained VPN infrastructure and managed user access controls.",
        ]),
    ],
    skills=["Linux (RHEL, Ubuntu)", "Ansible", "Bash", "Networking",
            "Hardware Troubleshooting", "Disaster Recovery", "Nagios",
            "VMware", "Cisco", "DNS", "LDAP", "Shell Scripting"],
    education="A.S. Network Administration, Community College, 2016  |  RHCSA Certified",
)

# ── Candidate 9: Backend / RAG Edge Case ─────────────────────────────────────

make_pdf(
    filename="09_Yuki_Tanaka_BackendArchitect.pdf",
    name="Yuki Tanaka",
    title="Backend Systems Architect",
    contact="yuki.tanaka@techventures.jp  |  github.com/yuki-backend",
    summary="Backend architect with 6 years building AI-augmented REST services. Expert in Node.js, LLM API integration, and vector search architectures.",
    experience=[
        ("Backend Systems Architect", "AI Startup, 2022–Present", [
            "Integrated the OpenAI API into a Node.js (Express) backend to generate automated customer responses using a Pinecone vector index for retrieval.",
            "Designed the REST architecture for a multi-tenant SaaS application handling 5k concurrent users.",
            "Deployed the monolithic Node.js service to Heroku with auto-scaling dynos; managed PostgreSQL add-on.",
            "Built semantic search functionality using Pinecone for similarity lookup over 500k embedded documents.",
            "Wrote API documentation using OpenAPI/Swagger; reduced integration time for partner teams by 40%.",
        ]),
        ("Node.js Developer", "Consulting Firm, 2018–2022", [
            "Developed RESTful microservices in Node.js/Express for financial data aggregation.",
            "Integrated third-party APIs (Stripe, Twilio) into backend workflows.",
            "Used MongoDB and Redis for caching and data persistence.",
        ]),
    ],
    skills=["Node.js", "Express", "Pinecone", "OpenAI API", "REST Architecture",
            "Heroku", "PostgreSQL", "MongoDB", "Redis", "Docker", "Swagger/OpenAPI",
            "JavaScript", "TypeScript"],
    education="B.E. Computer Science, Osaka University, 2018",
)

# ── Candidate 10: Complete Mismatch ──────────────────────────────────────────

make_pdf(
    filename="10_Lisa_Hartmann_Marketing.pdf",
    name="Lisa Hartmann",
    title="Digital Marketing Manager",
    contact="lisa.hartmann@marketpro.com  |  linkedin.com/in/lisahartmann",
    summary="Results-driven digital marketing manager with 7 years growing B2C brands through SEO, paid media, and data-driven campaigns.",
    experience=[
        ("Digital Marketing Manager", "E-Commerce Brand, 2020–Present", [
            "Led SEO strategy (technical and content) that increased organic traffic by 40% in 12 months.",
            "Managed Google Ads and Meta campaigns with a $500k monthly budget; achieved 3.2x ROAS.",
            "Tracked campaign analytics using Google Analytics 4 and built executive dashboards in Looker Studio.",
            "Designed marketing graphics and landing pages using Canva and Figma.",
            "Managed a team of 4 content creators and 2 paid media specialists.",
        ]),
        ("SEO Specialist", "Digital Agency, 2017–2020", [
            "Performed technical SEO audits and implemented structured data markup.",
            "Wrote long-form content and optimized for target keywords, improving rankings for 50+ clients.",
            "Used Ahrefs and SEMrush for keyword research and competitor analysis.",
        ]),
    ],
    skills=["SEO", "Google Ads", "Meta Ads", "Google Analytics", "Looker Studio",
            "Canva", "Figma", "Copywriting", "Content Strategy", "Ahrefs", "SEMrush"],
    education="B.A. Marketing Communications, Parsons School of Design, 2017",
)

# ── JD text files ─────────────────────────────────────────────────────────────

jds = {
    "JD1_Senior_Cloud_Native_Engineer.txt": """Senior Cloud-Native Engineer

Role: Architect and maintain our highly available infrastructure.

Requirements:
- 5+ years of experience in cloud infrastructure engineering
- Deep expertise in AWS (EC2, S3, RDS) — production-grade experience required
- Strong proficiency in Kubernetes and Docker containerization
- Experience building infrastructure as code using Terraform
- Backend programming in Go or Python
- Experience with CI/CD pipelines (Jenkins or GitHub Actions)
- Bonus: experience with Helm, Prometheus, Grafana
""",

    "JD2_AI_ML_Engineer.txt": """AI / Machine Learning Engineer

Role: Build our next-generation predictive models and AI agents.

Requirements:
- Strong Python programming (3+ years production use)
- Hands-on experience with deep learning frameworks (PyTorch or TensorFlow)
- Experience building Retrieval-Augmented Generation (RAG) pipelines
- Knowledge of vector databases (Pinecone, ChromaDB, or similar)
- Solid understanding of SQL and data pipelines
- Familiarity with LLMs and prompt engineering
- Bonus: experience with HuggingFace, LangChain, or ONNX
""",

    "JD3_Frontend_React_Developer.txt": """Frontend React Developer

Role: Create beautiful, responsive user interfaces for our SaaS platform.

Requirements:
- Expert in React.js and modern React hooks (useState, useEffect, useContext, custom hooks)
- Strong proficiency in TypeScript
- Experience with server-side rendering using Next.js
- Styling with Tailwind CSS
- Understanding of REST API integration
- State management experience (Redux or Zustand)
- Bonus: experience with Storybook, Jest, or accessibility standards
""",
}

for fname, content in jds.items():
    path = os.path.join(OUTPUT_DIR, fname)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"  ✓ {fname}")

print(f"\nDone — {len(os.listdir(OUTPUT_DIR))} files in {OUTPUT_DIR}/")
