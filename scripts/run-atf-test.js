const { spawn } = require('node:child_process');
const path = require('node:path');
const { resolveAtfTest } = require('./resolve-atf-test');

const [testName] = process.argv.slice(2);

// Run the SDK CLI with Node directly. Spawning npx fails on Windows: `npx` is `npx.cmd`,
// and Node refuses to spawn .cmd files without a shell.
const sdkCli = path.join(
    __dirname,
    '..',
    'node_modules',
    '@servicenow',
    'sdk',
    'bin',
    'index.js',
);

// `error` and `close` can both fire for one child process; print the summary once.
let completed = false;

/**
 * @param {string} output
 * @param {number} code
 * @returns {void}
 */
function finish(output, code) {
    if (completed) {
        return;
    }

    completed = true;
    const result = parseOutput(output);
    const resultLinks = findResultLinks(result);
    const summary = {
        testName,
        succeeded: code === 0,
        resultLink:
            resultLinks.find(({ path }) =>
                /links\.(result|output|details?)/i.test(path),
            )?.url ??
            resultLinks.find(({ path }) => !/progress/i.test(path))?.url ??
            null,
        resultLinks,
        result,
    };

    // eslint-disable-next-line no-console
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = code;
}

if (!testName || process.argv.length !== 3) {
    // eslint-disable-next-line no-console
    console.error('Usage: npm run test:atf -- <ATF test name>');
    process.exitCode = 1;
} else {
    let testSysId;
    try {
        testSysId = resolveAtfTest(
            testName,
            path.join(__dirname, '..', 'dist', 'app', 'update'),
        );
    } catch (error) {
        finish(
            JSON.stringify({ ok: false, error: { message: error.message } }),
            1,
        );
    }
    if (testSysId) {
        runTest(testSysId);
    }
}

/**
 * Runs an ATF test by its sys_id.
 * @param {string} testSysId The test's sys_id.
 * @returns {void}
 */
function runTest(testSysId) {
    const child = spawn(
        process.execPath,
        [
            sdkCli,
            'cicd',
            'test',
            'run',
            '--output',
            'json',
            '--test-sys-id',
            testSysId,
        ],
        { stdio: ['inherit', 'pipe', 'inherit'] },
    );
    let output = '';

    child.stdout.on('data', (chunk) => {
        output += chunk;
    });

    child.on('error', (error) => {
        // eslint-disable-next-line no-console
        console.error(`Unable to run the ATF test: ${error.message}`);
        finish('', 1);
    });

    child.on('close', (code) => {
        finish(output, code ?? 1);
    });
}

/**
 * @param {string} output
 * @returns {unknown}
 */
function parseOutput(output) {
    try {
        return JSON.parse(output);
    } catch (error) {
        return { rawOutput: output.trim(), parseError: error.message };
    }
}

/**
 * @param {unknown} value
 * @returns {{ path: string, url: string }[]}
 */
function findResultLinks(value, path = '') {
    if (!value || typeof value !== 'object') {
        return [];
    }

    if (Array.isArray(value)) {
        return value.flatMap((item, index) =>
            findResultLinks(item, `${path}[${index}]`),
        );
    }

    const links = [];
    for (const [key, nestedValue] of Object.entries(value)) {
        const nestedPath = path ? `${path}.${key}` : key;
        if (
            typeof nestedValue === 'string' &&
            (key === 'link' || key === 'url' || key === 'href') &&
            /^https?:\/\//.test(nestedValue)
        ) {
            links.push({ path: nestedPath, url: nestedValue });
        }

        links.push(...findResultLinks(nestedValue, nestedPath));
    }

    return links;
}
