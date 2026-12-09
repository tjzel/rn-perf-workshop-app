import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const DEFAULT_ORG = "perf-workshops";
const DEFAULT_PROJECT = "workshop-ops";
const DEFAULT_PERIOD = "14d";
const DEFAULT_OUT = "sentry-exports";

const ISSUE_SPECS = [
    {
        file: "d3-search-js-hang-issue.json",
        defect: "D3",
        description: "/search JS hang issue (staging-full)",
        query: "environment:staging-full",
        match: (issue) =>
            issue.issueCategory === "error" &&
            matchesAny(issueText(issue), [
                /js\s*hang/i,
                /javascript\s*hang/i,
                /event\s*loop\s*blocked/i,
                /js\s*thread\s*blocked/i,
            ]),
    },
];

const TRACE_SPECS = [];

const REDACTED_KEYS = new Set([
    "authorization",
    "cookie",
    "set-cookie",
    "x-sentry-auth",
    "sentry_key",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "password",
    "api_key",
    "apikey",
    "dsn",
    "email",
    "ip_address",
    "remote_addr",
    "user_ip",
    "geo",
    "user.geo.city",
    "user.geo.country_code",
    "user.geo.region",
    "user.geo.subdivision",
    "user.geo.subregion",
]);

function main() {
    const envLocal = loadEnvLocal(resolve(process.cwd(), ".env.local"));
    const sentryEnv = buildSentryEnv(envLocal);
    const options = parseArgs(process.argv.slice(2), envLocal);
    if (options.help) {
        printHelp();
        return;
    }

    const outDir = resolve(process.cwd(), options.out);
    if (!options.dryRun) {
        mkdirSync(outDir, { recursive: true });
    }

    const exported = [];
    const missing = [];

    const cachedIssueLists = new Map();
    for (const spec of ISSUE_SPECS) {
        const overrideId = options.issueOverrides.get(spec.file);
        const issueId = overrideId ?? findMatchingIssueId(options, spec, cachedIssueLists, sentryEnv);
        if (!issueId) {
            missing.push({ file: spec.file, defect: spec.defect, kind: "issue", reason: "No matching issue found" });
            console.log(`[skip] ${spec.file} — no matching issue`);
            continue;
        }
        const raw = runSentryJson(["issue", "view", `${options.org}/${issueId}`, "--json"], sentryEnv);
        const clean = redactValue(raw);
        writeArtifact(outDir, spec.file, clean, options.dryRun);
        exported.push({
            file: spec.file,
            defect: spec.defect,
            kind: "issue",
            id: clean.shortId ?? issueId,
            title: clean.title ?? spec.description,
        });
        console.log(`[ok]   ${spec.file} (${clean.shortId ?? issueId})`);
    }

    for (const spec of TRACE_SPECS) {
        const overrideId = options.traceOverrides.get(spec.file);
        const traceId = overrideId ?? findMatchingTraceId(options, spec, sentryEnv);
        if (!traceId) {
            missing.push({ file: spec.file, defect: spec.defect, kind: "trace", reason: "No matching trace found" });
            console.log(`[skip] ${spec.file} — no matching trace`);
            continue;
        }
        const raw = runSentryJson(
            ["trace", "view", `${options.org}/${options.project}/${traceId}`, "--json"],
            sentryEnv,
        );
        const clean = redactValue(raw);
        writeArtifact(outDir, spec.file, clean, options.dryRun);
        exported.push({
            file: spec.file,
            defect: spec.defect,
            kind: "trace",
            id: clean.traceId ?? traceId,
            title: `${clean.rootTransaction ?? ""} (${Math.round(clean.duration ?? 0)} ms)`,
        });
        console.log(`[ok]   ${spec.file} (${traceId})`);
    }

    for (const [file, issueId] of options.issueOverrides) {
        if (ISSUE_SPECS.some((s) => s.file === file)) {
            continue;
        }
        const raw = runSentryJson(["issue", "view", `${options.org}/${issueId}`, "--json"], sentryEnv);
        const clean = redactValue(raw);
        writeArtifact(outDir, file, clean, options.dryRun);
        exported.push({ file, defect: "custom", kind: "issue", id: clean.shortId ?? issueId, title: clean.title ?? "" });
        console.log(`[ok]   ${file} (${clean.shortId ?? issueId})`);
    }

    for (const [file, traceId] of options.traceOverrides) {
        if (TRACE_SPECS.some((s) => s.file === file)) {
            continue;
        }
        const raw = runSentryJson(
            ["trace", "view", `${options.org}/${options.project}/${traceId}`, "--json"],
            sentryEnv,
        );
        const clean = redactValue(raw);
        writeArtifact(outDir, file, clean, options.dryRun);
        exported.push({ file, defect: "custom", kind: "trace", id: clean.traceId ?? traceId, title: clean.rootTransaction ?? "" });
        console.log(`[ok]   ${file} (${traceId})`);
    }

    console.log(
        `\nExported ${exported.length} artifact(s), skipped ${missing.length}.` +
            (options.dryRun ? " (dry run — no files written)" : ` Saved to ${outDir}`),
    );
}

function loadEnvLocal(filePath) {
    const vars = {};
    if (!existsSync(filePath)) {
        return vars;
    }
    for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) {
            continue;
        }
        const eq = line.indexOf("=");
        if (eq <= 0) {
            continue;
        }
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        vars[key] = value;
    }
    return vars;
}

function buildSentryEnv(envLocal) {
    const env = { ...process.env };
    const exportToken = process.env.SENTRY_EXPORT_TOKEN || envLocal.SENTRY_EXPORT_TOKEN;
    if (exportToken) {
        env.SENTRY_AUTH_TOKEN = exportToken;
        env.SENTRY_FORCE_ENV_TOKEN = "1";
    } else if (env.SENTRY_AUTH_TOKEN?.startsWith("sntrys_")) {
        delete env.SENTRY_AUTH_TOKEN;
    }
    const sentryUrl = process.env.SENTRY_URL || envLocal.SENTRY_URL;
    if (sentryUrl) {
        env.SENTRY_URL = sentryUrl;
    }
    return env;
}

function parseArgs(argv, envLocal) {
    const options = {
        org: process.env.SENTRY_ORG || envLocal.SENTRY_ORG || DEFAULT_ORG,
        project: process.env.SENTRY_PROJECT || envLocal.SENTRY_PROJECT || DEFAULT_PROJECT,
        period: DEFAULT_PERIOD,
        out: DEFAULT_OUT,
        dryRun: false,
        help: false,
        issueOverrides: new Map(),
        traceOverrides: new Map(),
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--help" || arg === "-h") {
            options.help = true;
        } else if (arg === "--dry-run") {
            options.dryRun = true;
        } else if (arg === "--org") {
            options.org = requireValue(argv, ++i, "--org");
        } else if (arg === "--project") {
            options.project = requireValue(argv, ++i, "--project");
        } else if (arg === "--period") {
            options.period = requireValue(argv, ++i, "--period");
        } else if (arg === "--out") {
            options.out = requireValue(argv, ++i, "--out");
        } else if (arg === "--issue") {
            const [file, id] = parseOverride(requireValue(argv, ++i, "--issue"));
            options.issueOverrides.set(file, id);
        } else if (arg === "--trace") {
            const [file, id] = parseOverride(requireValue(argv, ++i, "--trace"));
            options.traceOverrides.set(file, id);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }

    return options;
}

function requireValue(argv, index, flag) {
    const value = argv[index];
    if (!value || value.startsWith("-")) {
        throw new Error(`Missing value for ${flag}`);
    }
    return value;
}

function parseOverride(raw) {
    const eq = raw.indexOf("=");
    if (eq <= 0 || eq === raw.length - 1) {
        throw new Error(`Expected <filename.json>=<id>, got: ${raw}`);
    }
    const file = raw.slice(0, eq);
    const id = raw.slice(eq + 1);
    return [file.endsWith(".json") ? file : `${file}.json`, id];
}

function printHelp() {
    console.log(
        [
            "Usage: node scripts/export-sentry-artifacts.mjs [options]",
            "",
            "Exports and redacts seeded Module 2 Sentry issues and traces into sentry-exports/.",
            "",
            "Options:",
            `  --org <slug>              Sentry organization slug (default: ${DEFAULT_ORG})`,
            `  --project <slug>          Sentry project slug (default: ${DEFAULT_PROJECT})`,
            `  --period <range>          Lookback period, e.g. 7d, 14d, 90d (default: ${DEFAULT_PERIOD})`,
            `  --out <dir>               Output directory (default: ${DEFAULT_OUT})`,
            "  --issue <file>=<id>       Pin a specific issue ID or short ID to an output file",
            "  --trace <file>=<traceId>  Pin a specific trace ID to an output file",
            "  --dry-run                 Fetch and match without writing files",
            "  -h, --help                Show this help text",
        ].join("\n"),
    );
}

function findMatchingIssueId(options, spec, cache, sentryEnv) {
    const cacheKey = `${spec.query}|${options.period}`;
    let issues = cache.get(cacheKey);
    if (!issues) {
        const result = runSentryJson(
            [
                "issue",
                "list",
                `${options.org}/${options.project}`,
                "--period",
                options.period,
                "--limit",
                "50",
                "--query",
                spec.query,
                "--json",
            ],
            sentryEnv,
        );
        issues = Array.isArray(result?.data) ? result.data : [];
        cache.set(cacheKey, issues);
    }
    const match = issues.find((issue) => spec.match(issue));
    return match ? match.shortId ?? match.id : null;
}

function findMatchingTraceId(options, spec, sentryEnv) {
    const result = runSentryJson(
        [
            "trace",
            "list",
            `${options.org}/${options.project}`,
            "--period",
            options.period,
            "--limit",
            "25",
            "--sort",
            spec.sort,
            "--query",
            spec.query,
            "--json",
        ],
        sentryEnv,
    );
    const traces = Array.isArray(result?.data) ? result.data : [];
    const first = traces[0];
    return first ? first.trace : null;
}

function issueText(issue) {
    return [
        issue.title,
        issue.culprit,
        issue.issueType,
        issue.issueCategory,
        issue.metadata?.type,
        issue.metadata?.value,
        issue.metadata?.filename,
        issue.metadata?.function,
    ]
        .filter(Boolean)
        .join(" ");
}

function matchesAny(text, patterns) {
    return patterns.some((pattern) => pattern.test(text));
}

function runSentryJson(args, env) {
    const stdout = execFileSync("sentry", args, {
        encoding: "utf8",
        env,
        maxBuffer: 32 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
    });
    return JSON.parse(stdout);
}

function redactValue(value) {
    if (typeof value === "string") {
        return redactString(value);
    }
    if (Array.isArray(value)) {
        return value.map((item) => redactValue(item));
    }
    if (value && typeof value === "object") {
        const out = {};
        for (const [key, entry] of Object.entries(value)) {
            if (REDACTED_KEYS.has(key.toLowerCase())) {
                out[key] = "<redacted>";
            } else {
                out[key] = redactValue(entry);
            }
        }
        return out;
    }
    return value;
}

function redactString(input) {
    return input
        .replace(/https?:\/\/[a-f0-9]+@[^/\s"']+\.sentry\.io\/\d+/gi, "https://<redacted>@<redacted>.sentry.io/<project>")
        .replace(/sntry[a-z]_[A-Za-z0-9._-]+/g, "<redacted-sentry-token>")
        .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer <redacted>")
        .replace(/\/Users\/[^/\s"']+\//g, "/Users/<redacted>/");
}

function writeArtifact(outDir, file, data, dryRun) {
    if (dryRun) {
        return;
    }
    writeFileSync(join(outDir, file), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

main();
