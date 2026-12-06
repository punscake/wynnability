// Usage: node getPresets.js [all|warrior|shaman|archer|assassin|mage]...
// Writes presets/api/<class>.json for each class.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// main.js reads page elements when it loads; there is no page in node, so every lookup finds nothing.
// It must be set before main.js is imported, which is why main.js and utils.js are imported dynamically.
globalThis.document ??= { getElementById : () => null };
const { BaseTree, Ability, TravelNode, COLUMNS } = await import('./main.js');
const { stripMinecraftFormatting } = await import('./utils.js');

const altAbilityIconDictionary = {
    'abilityTree.nodeWarrior' : 'skill',
    'abilityTree.nodeShaman' : 'skill',
    'abilityTree.nodeAssassin' : 'skill',
    'abilityTree.nodeMage' : 'skill',
    'abilityTree.nodeArcher' : 'skill',
    'abilityTree.nodeRed' : 'red',
    'abilityTree.nodeBlue' : 'blue',
    'abilityTree.nodePurple' : 'purple',
    'abilityTree.nodeYellow' : 'yellow',
    'abilityTree.nodeWhite' : 'white',
}
const altAbilityIconPlaceholder = 'magenta';

const websiteUsesDifferentSymbolsGrraah = {
    'ue007' : '✺',

    'ue01b' : '⚔',
    'ue005' : '✣',
    'ue001' : '✤',
    'ue003' : '✦',
    'ue004' : '❉',
    'ue002' : '✹',
    'ue000' : '❋',

    'ue01e' : '✧',
    'ue01f' : '⌛',
    'ue01d' : '☀',
    'ue01c' : '➼',
    'ue027' : '⌚',
    'ue006' : '❤',
    'ue00b' : '⬣',
    'ue00d' : '⬤',


    'ue01a' : '➽',

    'ue035' : '≈',
    'ue013' : '➲',

    'ue012' : '❁',
    'ue02a' : '☠',
    'ue015' : '✃',
    'ue037' : '✧',
    'ue025' : '💢',

    'ue022' : '',
    'ue023' : '',
    'ue024' : '',
    'ue020' : '⚕',
    'ue031' : '',

    'ue030' : '',
    'ue019' : '✜',
    'ue040' : '',
    'ue041' : '',
    'ue042' : '',
    'ue03a' : '',
    'ue03c' : '',
    'ue043' : '',
    'ue03b' : '',
    'ue03d' : '',
    'ue03e' : '',
    'ueo3f' : '',
};

const codeDictionaryColor = {
    '#000000' : '0',
    '#0000AA' : '1',
    '#00AA00' : '2',
    '#00AAAA' : '3',
    '#AA0000' : '4',
    '#AA00AA' : '5',
    '#FFAA00' : '6',
    '#AAAAAA' : '7',
    '#555555' : '8',
    '#5555FF' : '9',
    '#55FF55' : 'a',
    '#55FFFF' : 'b',
    '#FF5555' : 'c',
    '#FF55FF' : 'd',
    '#FFFF55' : 'e',
    '#FFFFFF' : 'f',
    '#87DD47' : 'g',
    '#FFE14D' : 'h',
    '#F747C2' : 'i',
    '#99E9FF' : 'j',
    '#FF4545' : 'k',
};

const codeDictionaryDecoration = {
    'line-through' : 'm',
    'underline' : 'n',
};

const codeDictionaryStyle = {
    'bolder' : 'l',
    'italic' : 'o',
};

const preferredDelimiter = '&';

const API_URL = 'https://api.wynncraft.com/v3/ability/tree/';
const CLASSES = ['warrior', 'shaman', 'archer', 'assassin', 'mage'];

// API colors are mixed case ('#87dd47'), map keys are upper case ('#87DD47')
const colorLookup = Object.fromEntries(
    Object.entries(codeDictionaryColor).map(([hex, code]) => [hex.toUpperCase(), code])
);

const BR_REGEX = /<\/?br\s*\/?>/gi;
const TAG_REGEX = /<\/?[a-zA-Z][^>]*>/g;
// Private use area symbols (U+E000 - U+E0FF), either as the real character or written out as ""
const SYMBOL_REGEX = /\\u(e[0-9a-fA-F]{3})|[-]/g;

const HTML_ENTITIES = { '&amp;' : '&', '&lt;' : '<', '&gt;' : '>', '&quot;' : '"', '&#39;' : "'", '&apos;' : "'", '&nbsp;' : ' ' };

function decodeEntities(text) {
    return text.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, entity => HTML_ENTITIES[entity]);
}

function convertSymbol(match, escaped) {
    const key = 'u' + (escaped ?? match.codePointAt(0).toString(16)).toLowerCase();
    const replacement = websiteUsesDifferentSymbolsGrraah[key];
    // Unmapped symbols, and ones whose replacement hasn't been filled in yet, are left as they are
    return replacement ? replacement : match;
}

/**
 * Reads the formatting codes of a single opening <span> tag
 * @returns {{color : string, formats : string}}
 */
function parseOpeningSpan(tag) {
    const styleMatch = tag.match(/style\s*=\s*(['"])(.*?)\1/i);
    if (styleMatch == null)
        return { color : '', formats : '' };

    let color = '';
    let formats = '';

    for (const declaration of styleMatch[2].split(';')) {
        const separator = declaration.indexOf(':');
        if (separator < 0)
            continue;

        const property = declaration.substring(0, separator).trim().toLowerCase();
        const value = declaration.substring(separator + 1).trim();

        switch (property) {
            case 'color': {
                const code = colorLookup[value.toUpperCase()];
                color = preferredDelimiter + (code ?? value);
                break;
            }
            case 'font-weight':
            case 'font-style':
                if (value in codeDictionaryStyle)
                    formats += preferredDelimiter + codeDictionaryStyle[value];
                break;
            case 'text-decoration':
            case 'text-decoration-line':
                for (const decoration of value.split(/\s+/))
                    if (decoration in codeDictionaryDecoration)
                        formats += preferredDelimiter + codeDictionaryDecoration[decoration];
                break;
            default:
                break;
        }
    }

    return { color : color, formats : formats };
}

// A tag, a run of text, or a lone '<' that does not start a tag
const TOKEN_REGEX = /<\/?[a-zA-Z][^>]*>|[^<]+|</g;
// Text that a reset color can not be placed after: anything other than spaces and symbols
const WORD_REGEX = /[\p{L}\p{N}]/u;

/**
 * Converts html of a single line (no line breaks) to minecraft formatting.
 * In minecraft formatting a color code clears styles and decorations, so it is used in place of a closing </span>:
 * when a span with styles or decorations closes, the next color code is moved to right after its text, before any spaces or symbols.
 * If words follow before any color is set, the color of the span they are in is set again there instead.
 */
function convertLine(html) {
    let result = '';

    /** @type {{color : string, formats : string}[]} open spans, innermost last */
    const openSpans = [];

    // Where the color that ends the last styled span goes, null when no styled span is waiting for one
    let resetAt = null;
    // Styles and decorations of the spans still open around the styled span: the reset color clears them too, so they are set again after it
    let resetFormats = '';

    const inheritedColor = () => openSpans.findLast(span => span.color != '')?.color ?? '';

    const placeReset = color => {
        // With no color to set there is no way to end the styles, they carry on
        if (color != '')
            result = result.substring(0, resetAt) + color + resetFormats + result.substring(resetAt);
        resetAt = null;
    };

    for (const [token] of html.matchAll(TOKEN_REGEX)) {

        if (/^<span\b/i.test(token)) {
            const span = parseOpeningSpan(token);

            if (resetAt != null && span.color != '') {
                placeReset(span.color);
                result += span.formats;
            } else {
                // A styled span without a color would pick up the styles still waiting to be ended
                if (resetAt != null && span.formats != '')
                    placeReset(inheritedColor());
                // Color first: in minecraft formatting a color code resets styles
                result += span.color + span.formats;
            }

            openSpans.push(span);
            continue;
        }

        if (/^<\/span\b/i.test(token)) {
            const span = openSpans.pop();
            if (span != null && span.formats != '') {
                resetAt = result.length;
                resetFormats = openSpans.map(openSpan => openSpan.formats).join('');
            }
            continue;
        }

        // Other tags are dropped
        if (/^<\/?[a-zA-Z]/.test(token))
            continue;

        const text = decodeEntities(token).replace(SYMBOL_REGEX, convertSymbol);
        if (resetAt != null && WORD_REGEX.test(text))
            placeReset(inheritedColor());
        result += text;
    }

    return result;
}

function isBolderLine(html) {
    return /font-weight\s*:\s*bolder/i.test(html);
}

function plainText(html) {
    return decodeEntities(html.replace(TAG_REGEX, '')).trim();
}

/**
 * Splits text (a string, or an array of lines as the API provides descriptions) into lines.
 * An array element that is only a </br> is an empty line, a </br> inside text starts a new line.
 * A </br> on the very first line (before any text) is removed instead.
 * @returns {{html : string, text : string}[]}
 */
function convertToLines(input) {
    const elements = Array.isArray(input) ? input : [String(input ?? '')];

    let lines = [];

    elements.forEach((element, index) => {
        const html = String(element ?? '');
        const isFirst = index == 0;

        if (html.replace(BR_REGEX, '').trim() == '' && html.match(BR_REGEX)?.length == 1) {
            if (!isFirst)
                lines.push('');
            return;
        }

        const pieces = html.split(BR_REGEX);
        // The first line ends with a </br> and has no text of its own: drop it along with the </br>
        if (isFirst && pieces.length > 1 && plainText(pieces[0]) == '')
            pieces.shift();

        lines.push(...pieces);
    });

    return lines.map(html => ({ html : html, text : convertLine(html) }));
}

function convertName(name) {
    return convertToLines(name).map(line => line.text).join('\n');
}

/**
 * @returns {{description : string, archetype : string}}
 */
function convertDescription(abilityJSON, archetypes) {
    let lines = convertToLines(abilityJSON.description);
    let archetype = '';

    const archetypeLineIndex = lines.findIndex(line => isBolderLine(line.html) && /\barchetype\b/i.test(plainText(line.html)));
    if (archetypeLineIndex > -1) {

        const archetypeName = plainText(lines[archetypeLineIndex].html).replace(/\s*\barchetype\b\s*/i, ' ').trim().toLowerCase();
        archetype = archetypes.find(a => stripMinecraftFormatting(a).trim().toLowerCase() == archetypeName) ?? '';
        if (archetype == '')
            console.warn(`Unknown archetype "${archetypeName}" in ability`, abilityJSON);

        const cutFrom = Math.max(0, archetypeLineIndex - 1);
        lines.splice(cutFrom, archetypeLineIndex - cutFrom + 1);
    }

    let linesToRemove = 1;

    const locks = abilityJSON.locks;
    if (locks != null)
        linesToRemove += 2 + (Array.isArray(locks) ? locks.length : 1);

    const requirements = abilityJSON.requirements;
    if (requirements != null && typeof requirements === 'object')
        linesToRemove += Object.keys(requirements).length;

    lines.splice(Math.max(0, lines.length - linesToRemove));

    return {
        description : lines.map(line => line.text).join('\n'),
        archetype : archetype,
    };
}

// Cells in one in-game page: 6 rows of 9
const CELLS_PER_PAGE = 6 * 9;

function toArray(value) {
    if (value == null)
        return [];
    return Array.isArray(value) ? value : [value];
}

/**
 * Converts API ability keys to BaseTree ids, skipping (and warning about) unknown keys.
 * The API is inconsistent with letter case ("powershots" for "powerShots"), so if there is no exact match keys are compared case-insensitively
 * @param {{string : int}} abilityIDs API ability key : BaseTree id
 * @param {{string : int}} abilityIDsLowercase lowercase API ability key : BaseTree id
 */
function lookUpIDs(keys, abilityIDs, abilityIDsLowercase, abilityKey, field) {
    const result = [];
    for (const rawKey of toArray(keys)) {
        const key = String(rawKey).trim();
        // The API sometimes has blank entries
        if (key == '')
            continue;

        const id = abilityIDs[key] ?? abilityIDsLowercase[key.toLowerCase()];
        if (id == null)
            console.warn(`${abilityKey}: unknown ability "${key}" in ${field}`);
        else
            result.push(id);
    }
    return result;
}

/**
 * Builds a BaseTree from the API json of a class
 * @returns {{tree : BaseTree, abilityIDs : {string : int}, links : {int : int[]}}}
 */
export function buildTree(classs, json) {
    const tree = new BaseTree(false);
    tree.properties.classs = classs;

    // API archetype key : converted archetype name
    const archetypeNames = {};

    for (const [key, archetypeJSON] of Object.entries(json.archetypes ?? {})) {
        archetypeNames[key] = convertName(archetypeJSON.name);
        tree.addArchetype(archetypeNames[key]);
    }

    const abilityList = Object.values(json.pages ?? {}).flatMap(page => Object.entries(page));

    // API ability key : id returned by addAbility
    const abilityIDs = {};

    for (const [key, abilityJSON] of abilityList) {

        let { description, archetype } = convertDescription(abilityJSON, tree.archetypes);
        const requirements = abilityJSON.requirements ?? {};

        let bContributeArchetype = true;
        const requiredArchetype = requirements.ARCHETYPE?.name;
        if (archetype == '' && requiredArchetype != null) {
            if (archetypeNames[requiredArchetype] == null)
                console.warn(`${key}: unknown archetype "${requiredArchetype}" in requirements`);
            else {
                archetype = archetypeNames[requiredArchetype];
                bContributeArchetype = false;
            }
        }

        const ability = new Ability({
            name : convertName(abilityJSON.name),
            description : description,
            archetype : archetype,
            bContributeArchetype : bContributeArchetype,
            pointsRequired : requirements.ABILITY_POINTS,
            archetypePointsRequired : requirements.ARCHETYPE?.amount,
            type : altAbilityIconDictionary[abilityJSON.icon?.value?.name] ?? altAbilityIconPlaceholder,
        });

        abilityIDs[key] = tree.addAbility(ability);
    }

    // Make the tree tall enough to hold every page that has abilities
    const lastPage = Math.max(tree.properties.pages, ...abilityList.map(([, abilityJSON]) => Number(abilityJSON.page) || 1));
    tree.properties.pages = lastPage;

    const abilityIDsLowercase = {};
    for (const [key, id] of Object.entries(abilityIDs)) {
        const lowercaseKey = key.toLowerCase();
        if (lowercaseKey in abilityIDsLowercase)
            console.warn(`Abilities "${key}" and another ability differ only by letter case, case-insensitive lookups of "${lowercaseKey}" may pick the wrong one`);
        else
            abilityIDsLowercase[lowercaseKey] = id;
    }

    // BaseTree id : BaseTree ids of abilities it is linked to
    const links = {};

    // BaseTree id : cellMap key the ability is placed at
    const abilityCells = {};

    for (const [key, abilityJSON] of abilityList) {

        const abilityID = abilityIDs[key];
        const requirements = abilityJSON.requirements ?? {};

        tree.abilities[abilityID] = new Ability({
            ...tree.abilities[abilityID],
            requires : lookUpIDs(requirements.NODE, abilityIDs, abilityIDsLowercase, key, 'requirements.NODE'),
            unlockingWillBlock : lookUpIDs(abilityJSON.locks, abilityIDs, abilityIDsLowercase, key, 'locks'),
        });

        links[abilityID] = lookUpIDs(abilityJSON.links, abilityIDs, abilityIDsLowercase, key, 'links');

        // slot counts from 0 within its page
        const cellID = (Number(abilityJSON.page) - 1) * CELLS_PER_PAGE + Number(abilityJSON.slot) + 1;
        tree.cellMap[cellID] = {
            travelNode : new TravelNode(),
            abilityID : abilityID,
        };
        abilityCells[abilityID] = cellID;
    }

    // BaseTree id : API ability key, for messages
    const abilityKeys = Object.fromEntries(Object.entries(abilityIDs).map(([key, id]) => [id, key]));

    for (const [abilityID, linkedIDs] of Object.entries(links)) {
        for (const linkedID of linkedIDs) {

            const fromCell = abilityCells[abilityID];
            const toCell = abilityCells[linkedID];

            // Links always point down the tree, one pointing up is an API error
            if (cellToCoordinates(toCell).y < cellToCoordinates(fromCell).y) {
                console.warn(`${abilityKeys[abilityID]}: links up to "${abilityKeys[linkedID]}", which is an API error, skipped`);
                continue;
            }

            connectCells(tree, fromCell, toCell);
        }
    }

    return { tree, abilityIDs, links };
}

// cellMap keys count from 1, so the rightmost column is a multiple of COLUMNS: shift by 1 to get the row and column
function cellToCoordinates(cellID) {
    return { x : (cellID - 1) % COLUMNS, y : Math.floor((cellID - 1) / COLUMNS) };
}

function coordinatesToCell(x, y) {
    return y * COLUMNS + x + 1;
}

/**
 * Sets the given TravelNode directions of a cell to 1, keeping its other directions and its ability
 */
function setConnections(tree, x, y, directions) {
    const cellID = coordinatesToCell(x, y);
    const cell = tree.cellMap[cellID] ?? (tree.cellMap[cellID] = {});

    const connections = {};
    for (const direction of directions)
        connections[direction] = 1;

    cell.travelNode = new TravelNode({ ...cell.travelNode, ...connections });
}

/**
 * Draws a path from one cell to another: sideways along the starting row until the column matches, then down
 */
function connectCells(tree, fromCellID, toCellID) {
    if (fromCellID == null || toCellID == null || fromCellID == toCellID)
        return;

    const from = cellToCoordinates(fromCellID);
    const to = cellToCoordinates(toCellID);

    if (to.x != from.x) {
        const step = to.x > from.x ? 1 : -1;
        const towards = step > 0 ? 'right' : 'left';
        const back = step > 0 ? 'left' : 'right';

        setConnections(tree, from.x, from.y, [towards]);
        for (let x = from.x + step; x != to.x; x += step)
            setConnections(tree, x, from.y, ['left', 'right']);
        setConnections(tree, to.x, from.y, [back]);
    }

    // Upward links are filtered out before this
    if (to.y > from.y) {
        setConnections(tree, to.x, from.y, ['down']);
        for (let y = from.y + 1; y < to.y; y++)
            setConnections(tree, to.x, y, ['up', 'down']);
        setConnections(tree, to.x, to.y, ['up']);
    }
}

const OUTPUT_FOLDER = join(dirname(fileURLToPath(import.meta.url)), 'presets', 'api');

async function getPreset(classs) {
    const response = await fetch(API_URL + classs, { headers : { 'Accept' : 'application/json' } });
    if (!response.ok)
        throw new Error(`HTTP error: ${response.status}`);

    const json = await response.json();
    const { tree, abilityIDs } = buildTree(classs, json);

    // Same output as BaseTree.downloadJSON
    const outputPath = join(OUTPUT_FOLDER, `${classs}.json`);
    writeFileSync(outputPath, JSON.stringify(tree, null, 0));

    console.log(`${classs}: ${tree.archetypes.length} archetypes, ${Object.keys(abilityIDs).length} abilities -> ${outputPath}`);
    return abilityIDs;
}

let requested = process.argv.slice(2).map(arg => arg.toLowerCase());
if (requested.length == 0 || requested.includes('all'))
    requested = CLASSES;

const unknown = requested.filter(classs => !CLASSES.includes(classs));
if (unknown.length > 0) {
    console.error(`Unknown class: ${unknown.join(', ')}. Use one of: all, ${CLASSES.join(', ')}`);
    process.exit(1);
}

mkdirSync(OUTPUT_FOLDER, { recursive : true });

let failed = false;
for (const classs of requested) {
    try {
        await getPreset(classs);
    } catch (e) {
        failed = true;
        console.error(`${classs} failed: ${e.message}`);
    }
}

if (failed)
    process.exit(1);
