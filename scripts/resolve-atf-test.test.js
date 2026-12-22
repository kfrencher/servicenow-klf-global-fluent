const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { resolveAtfTest } = require('./resolve-atf-test');

const FIRST_ID = '11111111111111111111111111111111';
const SECOND_ID = '22222222222222222222222222222222';

/**
 * Writes a compiled test record for a resolver test.
 * @param {string} directory The temporary metadata directory.
 * @param {string} id The test sys_id.
 * @param {string} name The XML-encoded test name.
 * @returns {void}
 */
function writeTest(directory, id, name) {
    fs.writeFileSync(
        path.join(directory, `sys_atf_test_${id}.xml`),
        `<record_update><sys_atf_test><sys_id>${id}</sys_id><name>${name}</name></sys_atf_test></record_update>`,
    );
}

test('resolves an exact name and decodes XML entities', (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'atf-resolver-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    writeTest(directory, FIRST_ID, 'TASK A &amp; B');
    writeTest(directory, SECOND_ID, 'TASK A');

    assert.equal(resolveAtfTest('TASK A & B', directory), FIRST_ID);
    assert.throws(() => resolveAtfTest('TASK', directory), /No built ATF test/);
});

test('rejects duplicate names', (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'atf-resolver-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    writeTest(directory, FIRST_ID, 'TASK duplicate');
    writeTest(directory, SECOND_ID, 'TASK duplicate');

    assert.throws(
        () => resolveAtfTest('TASK duplicate', directory),
        /Multiple built ATF tests/,
    );
});

test('reports missing build artifacts', (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'atf-resolver-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

    assert.throws(
        () => resolveAtfTest('TASK', path.join(directory, 'missing')),
        /Run npm run build/,
    );
});

test('rejects metadata whose sys_id does not match its filename', (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'atf-resolver-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    writeTest(directory, FIRST_ID, 'TASK');
    fs.renameSync(
        path.join(directory, `sys_atf_test_${FIRST_ID}.xml`),
        path.join(directory, `sys_atf_test_${SECOND_ID}.xml`),
    );

    assert.throws(
        () => resolveAtfTest('TASK', directory),
        /Invalid ATF test metadata/,
    );
});
