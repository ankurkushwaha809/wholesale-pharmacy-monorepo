import Link from "next/link";

export const metadata = {
  title: "KureMedi Policy Center",
  description:
    "Access KureMedi privacy policy, terms and conditions, FAQ, and support pages in one place.",
  alternates: {
    canonical: "/policy",
  },
  openGraph: {
    title: "KureMedi Policy Center",
    description:
      "Access KureMedi privacy policy, terms and conditions, FAQ, and support pages in one place.",
    url: "https://www.kuremedi.com/policy",
    type: "website",
  },
};

const policyLinks = [
  {
    href: "/privacy-policy",
    title: "Privacy Policy",
    description: "How we collect, use, store, and protect your data.",
  },
  {
    href: "/terms-and-conditions",
    title: "Terms & Conditions",
    description: "Rules for using the KureMedi app and website.",
  },
  {
    href: "/cancellation-and-refund",
    title: "Cancellation & Refund",
    description: "Policies regarding order cancellations, returns, and refunds.",
  },
  {
    href: "/faq",
    title: "FAQ",
    description: "Common questions about orders, payments, KYC, and support.",
  },
  {
    href: "/contact",
    title: "Contact",
    description: "Get help from the KureMedi support team.",
  },
];

export default function PolicyCenterPage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#ecfeff_0%,#f8fafc_38%,#ffffff_100%)] px-4 py-16">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-8 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-teal-700">
            KureMedi
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 sm:text-5xl">
            Policy Center
          </h1>
          <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
            Find KureMedi&apos;s privacy policy, terms, FAQ, and support
            information in one place. This page is designed so search engines
            can surface the official policy pages clearly.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {policyLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group rounded-[1.5rem] border border-slate-200 bg-white p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] transition-transform duration-200 hover:-translate-y-1 hover:border-teal-200"
            >
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-xl font-bold text-slate-950 group-hover:text-teal-700">
                  {item.title}
                </h2>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                  Open
                </span>
              </div>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {item.description}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
