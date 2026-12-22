const fs = require('node:fs');
const path = require('node:path');
const { DOMParser, onWarningStopParsing } = require('@xmldom/xmldom');

/**
 * Resolves an ATF test name from the compiled application metadata.
 * @param {string} testName The exact test name.
 * @param {string} updateDir The compiled metadata directory.
 * @returns {string} The test's sys_id.
 */
function resolveAtfTest(testName, updateDir) {
    let files;
    try {
        files = fs.readdirSync(updateDir);
    } catch (error) {
        if (error.code === 'ENOENT') {
            throw new Error(
                'Built ATF metadata not found. Run npm run build first.',
            );
        }
        throw error;
    }

    const matches = [];
    for (const file of files.filter((name) =>
        /^sys_atf_test_[0-9a-f]{32}\.xml$/i.test(name),
    )) {
        const document = new DOMParser({
            onError: onWarningStopParsing,
        }).parseFromString(
            fs.readFileSync(path.join(updateDir, file), 'utf8'),
            'text/xml',
        );
        const records = document.getElementsByTagName('sys_atf_test');
        if (records.length !== 1) {
            throw new Error(
                `Invalid ATF test metadata in ${file}. Run npm run build.`,
            );
        }
        const record = records.item(0);
        const names = record.getElementsByTagName('name');
        const ids = record.getElementsByTagName('sys_id');
        const id = ids.item(0)?.textContent;
        if (
            names.length !== 1 ||
            ids.length !== 1 ||
            !id ||
            file.toLowerCase() !== `sys_atf_test_${id.toLowerCase()}.xml`
        ) {
            throw new Error(
                `Invalid ATF test metadata in ${file}. Run npm run build.`,
            );
        }
        if (names.item(0).textContent === testName) {
            matches.push(id);
        }
    }

    if (matches.length === 0) {
        throw new Error(
            `No built ATF test found with name '${testName}'. Run npm run build and check the test name.`,
        );
    }
    if (matches.length > 1) {
        throw new Error(`Multiple built ATF tests found with name '${testName}'.`);
    }
    return matches[0];
}

module.exports = { resolveAtfTest };
