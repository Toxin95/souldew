// Server texts in the player's language. The server answers errors as { error, code, vars } (server/lib/fsutil.mjs
// httpError) and writes a build's log as { code, text, vars } lines (fsutil.mjs logLine); its own `error` / `text` is
// English and only shows for a code these tables don't know. test/i18n-leaks.test.mjs keeps every code the server
// sends in TEXTS.
import { t } from './i18n.mjs';
import { IS_MAC } from './platform.mjs';

/** Java starts and crashes (#40) – on a Mac almost always because System Integrity Protection is off. `extra`: what may follow. */
export function javaCrashText(extra = '') {
  const base = IS_MAC
    ? t('err.javaCrashMac', 'Java crashes on this Mac, so the randomizer can’t run – usually because System Integrity Protection (SIP) is turned off. Turn SIP back on, then try again.')
    : t('err.javaCrash', 'Java crashes on this computer, so the randomizer can’t run. Save diagnostics (Settings › About) and send them to us.');
  return extra ? `${base} ${extra}` : base;
}

/** Which file a randomizer file error is about (toolchain.mjs ioFailure `where`). */
const randoFile = (where) => where === 'game' ? t('err.randoFile.game', 'the game file')
  : where === 'output' ? t('err.randoFile.output', 'the new game in the run folder')
    : where === 'work' ? t('err.randoFile.work', 'the randomizer’s working files')
      : t('err.randoFile.other', 'a file');

/** The accounts service's error codes (souldew-accounts docs/API.md §0.3), passed on by the local server as vars.code. */
function accountError({ code, field, retryAfter } = {}) {
  const fields = {
    friends: t('acctErr.limitFriends', 'Your friends list is full.'),
    outgoing_requests: t('acctErr.limitRequests', 'You have too many open friend requests – wait until some are answered.'),
    invites: t('acctErr.limitInvites', 'You have too many open invites – cancel one first.'),
  };
  return {
    rate_limited: retryAfter ? t('acctErr.rateIn', 'Slow down a little – try again in {n} s.', { n: retryAfter }) : t('acctErr.rate', 'Too many tries – try again a bit later.'),
    locked_out: t('acctErr.locked', 'Too many tries – this is locked for a while. Try again tomorrow.'),
    text_rejected: t('acctErr.text', 'That text isn’t allowed – links, mentions and some words are filtered.'),
    handle_taken: t('acctErr.handleTaken', 'That handle is taken – try another one.'),
    already_friends: t('acctErr.alreadyFriends', 'You’re already friends.'),
    limit_reached: fields[field] || t('acctErr.limit', 'A limit is reached.'),
    not_found: t('acctErr.notFound', 'Nobody found – check the handle or friend code.'),
    not_friends: t('acctErr.notFriends', 'You can only do that with friends.'),
    not_entitled: t('acctErr.notEntitled', 'That needs souldew+.'),
    forbidden: t('acctErr.forbidden', 'That isn’t possible – you may have blocked this player.'),
    account_suspended: t('acctErr.suspended', 'This souldew account is suspended.'),
    conflict: t('acctErr.conflict', 'That isn’t possible any more – it may have expired.'),
    invalid_field: t('acctErr.invalid', 'That doesn’t look right – check what you typed.'),
    opt_in_required: t('acctErr.optIn', 'Turn on “Show my runs on my profile” first.'),
    not_configured: t('acctErr.notConfigured', 'The account service isn’t ready yet – try again later.'),
    signed_in: t('acctErr.signedIn', 'You’re already signed in – sign out first to use another account.'),
  }[code] || t('acctErr.other', 'The account service had a problem – try again later.');
}

const TEXTS = {
  acct: (v) => accountError(v),
  acctOffline: () => t('acctErr.offline', 'Can’t reach the souldew account service. Check your internet connection.'),
  acctSignedOut: () => t('acctErr.signedOut', 'You’re signed out of your souldew account.'),
  acctBrowser: () => t('acctErr.browser', 'Your browser couldn’t be opened for signing in.'),
  requestTooLarge: () => t('err.requestTooLarge', 'Request too large'),
  // souldew+ pack (server/lib/pluspack.mjs) – the pack client handles these itself, the texts are for diagnostics
  plusDownload: () => t('err.plusDownload', 'The souldew+ download failed'),
  plusTooLarge: () => t('err.plusTooLarge', 'The souldew+ download is too large'),
  plusUrl: () => t('err.plusUrl', 'This souldew+ download address isn’t allowed'),
  plusFormat: () => t('err.plusFormat', 'The download is not a souldew+ pack'),
  plusSignature: () => t('err.plusSignature', 'The souldew+ pack is not signed by souldew'),
  plusNone: () => t('err.plusNone', 'No souldew+ pack on this computer'),
  plusPreviews: () => t('err.plusPreviews', 'The souldew+ previews can’t be loaded right now'),
  plusNoDev: () => t('err.plusNoDev', 'No test pack configured'),
  plusAnswer: () => t('err.plusAnswer', 'The account service’s souldew+ answer was incomplete'),
  fileTooLarge: () => t('err.fileTooLarge', 'File too large'),
  emptyFile: () => t('err.emptyFile', 'Empty file'),
  badJson: () => t('err.badJson', 'Invalid JSON'),
  jsonObject: () => t('err.jsonObject', 'JSON object expected'),
  idMissing: () => t('err.idMissing', 'ID missing'),
  emptySave: () => t('err.emptySave', 'Empty save file – not saved'),
  noSaveYet: () => t('err.noSaveYet', 'No save file yet'),
  // importing a save (server/lib/saveimport.mjs, shared/savefile.mjs)
  saveImportSize: (v) => t('err.saveImportSize', 'This file is {size} – no cartridge of this system saves that much. Save files here are {sizes}.', v),
  saveImportEmpty: () => t('err.saveImportEmpty', 'This file holds no save – nothing was ever saved in it.'),
  saveImportNocash: () => t('err.saveImportNocash', 'This is a No$GBA save in its own format. Export it as a raw .sav in No$GBA first.'),
  saveImportFormat: () => t('err.saveImportFormat', 'This file can’t be read as a save.'),
  saveImportSystem: () => t('err.saveImportSystem', 'Saves of this system can’t be imported.'),
  saveImportCtrFiles: (v) => t('err.saveImportCtrFiles', 'The backup has {n} files – too many for a game’s save. Pick the folder of one backup.', v),
  saveImportZip: () => t('err.saveImportZip', 'The zip should hold exactly one save file.'),
  saveImportConfirm: () => t('err.saveImportConfirm', 'Importing a save into a run needs your confirmation.'),
  saveGameRunning: () => t('err.saveGameRunning', 'The game is still running – close it first, then import the save.'),
  saveFileLocked: (v) => t('err.saveFileLocked', 'The save file is locked – another program may be using it ({detail}). Close it and try again.', v),
  saveDiskProblem: (v) => t('err.saveDiskProblem', 'The disk refused the save ({detail}) – it may be full or failing. Your old save is untouched.', v),
  saveWriteFailed: (v) => t('err.saveWriteFailed', 'The save couldn’t be written ({detail}). Your old save is untouched.', v),
  noImportToUndo: () => t('err.noImportToUndo', 'There is no import to undo any more.'),
  importBackupGone: () => t('err.importBackupGone', 'The backup to go back to is gone.'),
  ctrSaveNotStarted: () => t('err.ctrSaveNotStarted', 'Start this game in souldew once and save in it first – then its save can be replaced.'),
  introEmpty: () => t('err.introEmpty', 'There is no game save in this file yet – save in the game first'),
  introUnsupported: () => t('err.introUnsupported', 'Intro saves don’t work for this game'),
  runNotFound: () => t('err.runNotFound', 'Run not found'),
  backupGone: () => t('err.backupGone', 'The backup folder is gone – it was moved or deleted.'),
  runBuilding: () => t('err.runBuilding', 'This run is being built right now'),
  runIsLocal: () => t('err.runIsLocal', 'This run was created on this computer and can’t be replaced by a run pack'),
  notHost: () => t('err.notHost', 'Only the host can change the rules of this run'),
  badRules: () => t('err.badRules', 'Invalid rules'),
  badDraw: () => t('err.badDraw', 'This draw isn’t valid'),
  noRomForPlayer: () => t('err.noRomForPlayer', 'No ROM for this player'),
  romNotBuilt: () => t('err.romNotBuilt', 'The ROM for this player hasn’t been built yet'),
  badPath: () => t('err.badPath', 'Invalid path'),
  badPlayer: () => t('err.badPlayer', 'Invalid player'),
  badSlot: () => t('err.badSlot', 'Invalid slot'),
  badRun: () => t('err.badRun', 'Invalid run'),
  badRunId: () => t('err.badRunId', 'Invalid run ID'),
  badMode: (v) => t('err.badMode', 'Unknown mode: {mode}', v),
  playersGap: () => t('err.playersGap', 'Players must be p1 to p4 without gaps'),
  noBuildPlayer: () => t('err.noBuildPlayer', 'No valid player to build'),
  packInvalid: () => t('err.packInvalid', 'Not a valid run pack'),
  packNewer: (v) => t('err.packNewer', 'This run needs souldew {version} or newer – update souldew to join it', v),
  packNewerAny: () => t('err.packNewerAny', 'This run needs a newer souldew – update souldew to join it'),
  packBroken: (v) => t('err.packBroken', 'The run pack is damaged ({what})', v),
  badWebhook: () => t('err.badWebhook', 'Invalid Discord webhook URL'),
  liveCard: (v) => t('err.liveCard', 'The card image couldn’t be made ({what}).', v),
  liveMeta: (v) => t('err.liveMeta', 'The post’s text isn’t valid ({field}).', v),
  unknownEmulator: () => t('err.unknownEmulator', 'Unknown emulator'),
  emuOffline: (v) => t('err.emuOffline', 'GitHub can’t be reached, so {emu} can’t be downloaded – check the internet connection and try again ({detail})', v),
  emuGithub: (v) => t('err.emuGithub', 'GitHub answered with an error ({status}) – try installing {emu} again later', v),
  emuNoAsset: (v) => t('err.emuNoAsset', 'The latest {emu} release has no download for {platform}', v),
  emuDownload: (v) => t('err.emuDownload', 'Downloading {emu} failed ({detail}) – try again', v),
  emuUnpack: (v) => t('err.emuUnpack', 'Unpacking {emu} failed ({detail}). Nothing was changed – try again.', v),
  emuWrite: (v) => t('err.emuWrite', '{emu} couldn’t be saved in souldew’s tools folder ({detail}) – is the disk full or the folder protected?', v),
  emuInUse: (v) => t('err.emuInUse', '{emu} is still running or its files are in use – close {emu} and try again', v),
  emuNotInstalled: (v) => t('err.emuNotInstalled', '{emu} isn’t installed – install it in Settings › Games', v),
  emuLaunch: (v) => t('err.emuLaunch', '{emu} couldn’t be started ({detail})', v),
  confirmMissing: () => t('err.confirmMissing', 'Please confirm first'),
  badRomUrl: () => t('err.badRomUrl', 'Invalid game address'),
  romNotFound: () => t('err.romNotFound', 'Game file not found'),
  ctrNoVulkan: () => t('err.ctrNoVulkan', 'Your graphics driver has no Vulkan, which souldew’s 3DS player needs – install the latest driver for your graphics card from NVIDIA, AMD or Intel and restart the computer. Until then, 3DS games can play in Azahar (Settings › Games).'),
  ctrMissing: () => t('err.ctrMissing', 'The 3DS part of souldew is missing – reinstall souldew, or play 3DS games in Azahar (Settings › Games)'),
  badKey: () => t('err.badKey', 'Invalid save key'),
  noCtrSession: () => t('err.noCtrSession', 'No 3DS game is running'),
  ctrEnded: () => t('err.ctrEnded', 'The 3DS game has stopped'),
  badCommand: () => t('err.badCommand', 'Invalid command'),
  nativeMissing: () => t('err.nativeMissing', 'The fast player is missing for this system – the built-in emulator plays it instead'),
  nativeSystem: () => t('err.nativeSystem', 'The fast player doesn’t play this system'),
  noNativeSession: () => t('err.noNativeSession', 'No game is running in the fast player'),
  linkSystem: () => t('linkplay.system', 'Linking isn’t available for this game yet.'),
  linkHack: () => t('linkplay.hack', 'Trades and battles over the link aren’t available for this ROM hack – it changed its Pokémon and its link too much to be sure they work.'),
  linkSeats: () => t('err.linkSeats', 'These players can’t be linked'),
  linkMissing: () => t('linkplay.missing', 'This version of souldew can’t link games yet – update it on both computers.'),
  // Play together (shared/playtogether.mjs)
  togetherBuiltIn: () => t('err.togetherBuiltIn', 'Play together runs in souldew’s own player – that way your game keeps one save. Play it here or from the library.'),
  togetherOneSlot: () => t('err.togetherOneSlot', 'In Play together each computer builds only its own player’s game.'),
  togetherSystem: () => t('err.togetherSystem', 'Play together needs a game that can link: a Game Boy, Game Boy Advance or DS game.'),
  linkRomMissing: () => t('linkplay.romMissing2', 'A player’s game isn’t on one of the computers – the link needs every player’s game on every computer.'),
  linkSaveDiffers: () => t('linkplay.saveDiffers', 'A save arrived damaged. Try again.'),
  linkStateDiffers: () => t('linkplay.stateDiffers', 'A player’s game arrived damaged. Try again.'),
  linkOwnMissing: () => t('linkplay.ownMissing', 'Your own game for this run isn’t built on this computer.'),
  linkPickDiffers: () => t('err.linkPickDiffers', 'That file isn’t exactly the same game (its SHA-1 differs).'),
  linkBuildNoRom: () => t('err.linkBuildNoRom', 'The run’s base game isn’t in your library – add it, then build again.'),
  linkBuildNoPatch: () => t('err.linkBuildNoPatch', 'The run’s ROM hack patch isn’t in your library – add it, then build again.'),
  nativeEnded: () => t('err.nativeEnded', 'The game has stopped'),
  nativeBusy: () => t('err.nativeBusy', 'The game is busy – try again in a moment'),
  linkRefused: () => t('err.linkRefused', 'The games couldn’t be linked on this computer – your game goes on as it was.'),
  badSave: () => t('err.badSave', 'Invalid save file'),
  saveTooLarge: () => t('err.saveTooLarge', 'The save file is too large'),
  emulatorOpen: (v) => t('err.emulatorOpen', '{emu} is already open – start the game there, or close {emu} and start it from here', v),
  ctrNoPatch: () => t('err.ctrNoPatch', 'Nintendo 3DS games can’t be patched here'),
  ctrInArchive: () => t('err.ctrInArchive', 'Unpack the 3DS game from its archive into the library first'),
  ctrCia: () => t('err.ctrCia', 'A .cia file can’t be started in souldew’s built-in 3DS player – it is installed, not started. Play it in Azahar: choose File › Install CIA… there, then start the game from Azahar’s list. Live data works the same.'),
  shinyUnsupported: () => t('err.shinyUnsupported', 'This run changes the shiny rate, and souldew can’t build that into this copy of the game – it needs an original Gen 3–5 game (Game Boy Advance or DS).'),
// (one text for playing and randomizing: the player, the randomizer and Azahar all need a decrypted dump)
  ctrEncrypted: () => t('err.ctrEncrypted', 'This 3DS game file is encrypted. souldew and Azahar only play decrypted copies of your own games (.3ds, .cci or .cxi), and the randomizer needs a decrypted copy too – souldew doesn’t decrypt games.'),
  ctrIncomplete: () => t('err.ctrIncomplete', 'This 3DS game file is incomplete – part of the game is missing, so it would only show a black screen. This happens when copying it was interrupted (souldew or the computer closed meanwhile) or a download stopped. Add the same game file again (Library › Add files) – it replaces the broken copy.'),
  notCtr: () => t('err.notCtr', 'Not a Nintendo 3DS game'),
  notCtrUpdate: () => t('err.notCtrUpdate', 'Not a 3DS game update'),
  ctrNoSpace: (v) => t('err.ctrNoSpace', 'Not enough disk space: the randomized 3DS games need about {need} GB, {free} GB are free.', v),
  ctrMemory: () => t('err.ctrMemory', 'Not enough memory for the 3DS randomizer (it needs up to 4.5 GB). Close other programs and try again.'),
  ctrTimeout: () => t('err.ctrTimeout', 'The 3DS randomizer took too long and was stopped. Try again – a fast drive helps.'),
  randoFailed: (v) => t('err.randoFailed', 'The randomizer can’t build this game with these settings – its data isn’t where the randomizer expects it, as in some ROM hacks and releases. Try another preset, or play without the randomizer. (Randomizer error: {what})', v),
  randoTimeout: () => t('err.randoTimeout', 'The randomizer took too long and was stopped. Try again.'),
  // a file the randomizer couldn't read or write (server/lib/toolchain.mjs ioFailure): {what} is the system's own words
  randoNoSpace: (v) => t('err.randoNoSpace', 'The disk ran full while the randomizer was writing {file} ({what}). Free up a few GB – a randomized 3DS game takes about 3 GB, plus about 1 GB while it is built – and build again.', { ...v, file: randoFile(v?.where) }),
  randoNoAccess: (v) => IS_MAC ? t('err.randoNoAccessMac', 'souldew isn’t allowed to use {file} ({what}). On a Mac: System Settings › Privacy & Security › Files and Folders (or Full Disk Access) – allow souldew there. If it’s the game file, you can also move it into souldew’s library folder and add it again. Then build again.', { ...v, file: randoFile(v?.where) })
    : t('err.randoNoAccess', 'souldew isn’t allowed to use {file} ({what}). Check that your user account may use that folder and that no security program blocks souldew (on Windows: Windows Security › Virus & threat protection › Ransomware protection › Controlled folder access). If it’s the game file, you can also move it into souldew’s library folder and add it again. Then build again.', { ...v, file: randoFile(v?.where) }),
  randoReadFailed: (v) => t('err.randoReadFailed', 'The game file couldn’t be read completely ({what}). Is it on an external drive, a network folder or in iCloud Drive? Copy it onto the computer’s own disk – best into souldew’s library folder – add it again and build again. If that doesn’t help, the copy is damaged: get the game file again.', v),
  randoIoFailed: (v) => t('err.randoIoFailed', 'The randomizer stopped at a file error: {what} ({file}). Check that the drive has free space and that souldew may use the folder, then build again. If it happens again, save the diagnostics (Help › Save diagnostics) and send them along.', { ...v, file: randoFile(v?.where) }),
  badEmulatorPath: () => t('err.badEmulatorPath', 'Invalid emulator path'),
  scriptMissing: () => t('err.scriptMissing', 'The mGBA script is missing – restart souldew to create it again'),
  emulatorRunning: () => t('err.emulatorRunning', 'The external emulator is still running. Save in the game, close the emulator, then try again.'),
  noWatchedSave: () => t('err.noWatchedSave', 'No watched save file for this run.'),
  graveyardCheckFailed: () => t('err.graveyardCheckFailed', 'The check after editing failed – the save file was not changed.'),
  presetName: () => t('err.presetName', 'The preset needs a name'),
  presetNotFound: () => t('err.presetNotFound', 'Preset not found'),
  presetValues: () => t('err.presetValues', 'The preset’s settings are missing'),
  presetLimit: (v) => t('err.presetLimit', 'At most {max} presets', v),
  noFile: () => t('err.noFile', 'No file given'),
  notInLibrary: () => t('err.notInLibrary', 'The file is not in a library folder'),
  pathNotApproved: (v) => t('err.pathNotApproved', '{name} isn’t in a folder souldew may read – add it with “Add files” instead', v),
  folderNotApproved: (v) => t('err.folderNotApproved', 'The folder {name} wasn’t picked in souldew’s folder dialog – choose it with “Use a folder”', v),
  fileNotFound: () => t('err.fileNotFound', 'File not found'),
  fileNotFoundNamed: (v) => t('err.fileNotFoundNamed', 'File not found: {name}', v),
  notInArchive: (v) => t('err.notInArchive', '“{entry}” not found in the archive', v),
  diskFull: (v) => t('err.diskFull', 'Not enough free disk space for {name}: it needs {need}, {free} are free. Free up some space and try again.', v),
  zipEntryUnsafe: (v) => t('err.zipEntryUnsafe', 'The zip holds a file with an unsafe name ({name}) – nothing was unpacked', v),
  zipDamaged: (v) => t('err.zipDamaged', '{name} is damaged in the zip (its checksum doesn’t match) – download it again', v),
  zipMethod: (v) => t('err.zipMethod', '{name} is packed in a way souldew can’t unpack (encrypted, or not a normal zip) – unpack it yourself and add the file', v),
  unpackFailed: (v) => t('err.unpackFailed', '{name} couldn’t be unpacked: {why}', v),
  badRomHack: () => t('err.badRomHack', 'This ROM hack choice isn’t valid'),
  uploadType: () => t('err.uploadType', 'Only ROMs (.gb/.gbc/.gba/.nds), patches or .zip'),
  archiveUnsupported: () => t('lib.skipArchive', 'souldew can’t open .7z or .rar archives – unpack the game first (with 7-Zip, for example), then add the .3ds, .cci or .cxi file.'),
  importFailed: (v) => t('err.importFailed', '{name} couldn’t be copied into the library ({why}). Another program may be using the file – close it (or wait for the virus scan) and try again.', v),
  importVerify: (v) => t('err.importVerify', 'The copy of {name} doesn’t match the original, so it wasn’t added. Try again – if it happens again, the drive may have a problem.', v),
  notRom: () => t('err.notRom', 'Not a ROM file'),
  notPatch: () => t('err.notPatch', 'Not a patch file'),
  badCoverId: () => t('err.badCoverId', 'Invalid picture ID'),
  coverType: () => t('err.coverType', 'Only PNG, JPEG or WebP pictures'),
  coverTooLarge: () => t('err.coverTooLarge', 'Picture too large (4 MB at most)'),
  noCover: () => t('err.noCover', 'No picture of your own yet'),
  noRun: () => t('err.noRun', 'No run yet'),
  discordFailed: (v) => t('err.discordFailed', 'Discord didn’t take the message (HTTP {status})', v),
  badThumb: () => t('err.badThumb', 'The screenshot isn’t a JPEG picture'),
  badRequest: () => t('err.badRequest', 'The request isn’t valid'),
  badSeed: (v) => t('err.badSeed', 'Invalid seed for {name}', v),
  patchNoFit: (v) => t('err.patchNoFit', 'The ROM hack’s patch doesn’t fit this game file ({detail}) – it was made for another copy of the game, or the file is damaged.', v),
  wrongBaseRom: (v) => t('err.wrongBaseRom', 'Wrong base ROM: {name} needs the game with CRC32 {expected}, this one has {found}.', v),
  patchResult: (v) => t('err.patchResult', 'Patching gave another game than {name} should (CRC32 {found} instead of {expected}) – is it the right base ROM?', v),
  // Java starts and crashes (#40: macOS 27 on Apple Silicon with System Integrity Protection off – every HotSpot JVM)
  javaCrash: () => javaCrashText(),
  // Settings › Games › Storage (server/lib/storage.mjs)
  storageBusy: () => t('err.storageBusy', 'Close the game first – souldew doesn’t clean up while a game or a build is running.'),
  storageWhat: () => t('err.storageWhat', 'There’s nothing to clean up there.'),
  storageDev: () => t('err.storageDev', 'Storage isn’t shown when souldew runs from its source folder.'),
  javaMissing: () => t('err.javaMissing', 'Java wasn’t found, so the randomizer can’t run. Install Java (e.g. Temurin 21 from adoptium.net) and restart the app.'),
  uprMissing: () => t('err.uprMissing', 'The randomizer (Universal Pokémon Randomizer ZX) is missing – reinstall souldew, or play without the randomizer.'),
  uprDownload: (v) => t('err.uprDownload', 'Downloading the randomizer failed ({detail}) – check the internet connection and try again.', v),
  uprChecksum: () => t('err.uprChecksum', 'The randomizer download is damaged – nothing was installed. Try again.'),
  // a HeartGold / SoulSilver save the graveyard or the save watcher can't use (shared/gen4save.mjs)
  saveTooSmall: (v) => t('err.saveTooSmall', 'The save file is too small ({size} bytes) – a HeartGold / SoulSilver save has 512 KB.', v),
  saveNotFound: () => t('err.saveNotFound', 'No valid save in the file – save once in the game first.'),
  saveAmbiguous: () => t('err.saveAmbiguous', 'The save file isn’t clear about the latest save – save once in the game and try again.'),
  teamEmpty: () => t('err.teamEmpty', 'The team can’t become empty – at least one Pokémon has to stay in it.'),
  boxesFull: () => t('err.boxesFull', 'No free box slots left.'),
};

// the lines of a build's log (server/lib/build.mjs, roms.mjs)
const LOG_TEXTS = {
  romLoaded: (v) => t('buildLog.romLoaded', 'Base ROM loaded ({mb} MB, CRC32 {crc})', v),
  patchCached: (v) => t('buildLog.patchCached', 'Patched ROM from the cache (CRC32 {crc})', v),
  patchApplying: (v) => t('buildLog.patchApplying', 'Applying the patch ({format}, {mb} MB) …', v),
  patchApplied: (v) => t('buildLog.patchApplied', 'Patch applied in {s} s – result CRC32 {crc}', v),
  ctrGame: (v) => t('buildLog.ctrGame', '3DS game {code} ({mb} MB)', v),
  ctrCopy: () => t('buildLog.ctrCopy', 'Copying the 3DS game into the run folder …'),
  shinyRate: (v) => t('buildLog.shinyRate', 'Shiny rate 1/{rate} built in', v),
  shinyTrainers: (v) => t('buildLog.shinyTrainers', 'Shiny rate 1/{rate} built in (trainers’ Pokémon too)', v),
  ctrReuse: (v) => t('buildLog.ctrReuse', 'Same seed as {from} – using their game for {name}', v),
  ctrRandomize: (v) => t('buildLog.ctrRandomize', 'Randomizing the 3DS game for {name} (seed {seed}) – this takes a few minutes …', v),
  ctrHash: (v) => t('buildLog.ctrHash', 'Done in {s} s – computing the checksum …', v),
  randomize: (v) => t('buildLog.randomize', 'Randomizing the ROM for {name} (seed {seed}) …', v),
  randomized: (v) => t('buildLog.randomized', 'Done in {s} s', v),
  romMatches: (v) => t('buildLog.romMatches', '✔ The ROM for {name} is byte-identical to your friend’s', v),
  romDiffers: (v) => t('buildLog.romDiffers', '⚠ The ROM for {name} differs from the run pack (another base ROM or version?)', v),
  romPairMate: (v) => t('buildLog.romPairMate', 'ℹ {name} plays the other edition of the pair than the host – that’s fine, everyone plays their own copy', v),
  romPairRando: (v) => t('buildLog.romPairRando', 'ℹ {name} plays the other edition with the host’s randomizer settings – their world is their own', v),
  romOwnWorld: (v) => t('buildLog.romOwnWorld', 'ℹ {name} plays another release with the host’s randomizer settings – their world is their own', v),
  introApplied: () => t('buildLog.introApplied', 'Your game starts from your intro save'),
  romOtherRelease: (v) => t('buildLog.romOtherRelease', 'ℹ The ROM for {name} is another release of the game than the host’s – that’s fine, everyone plays their own copy', v),
};

/** The text to show for a failed API call: translated when the server sent a known code, else its own message. */
export function serverErrorText({ code, vars, error } = {}, status) {
  const text = code && Object.hasOwn(TEXTS, code) ? TEXTS[code](vars || {}) : '';
  return text || error || (status ? `HTTP ${status}` : '');
}

/** One line of a build's log in the player's language (a plain string – an older server's line – as it is). */
export function buildLogText(line) {
  if (!line || typeof line !== 'object') return String(line ?? '');
  return (line.code && Object.hasOwn(LOG_TEXTS, line.code) ? LOG_TEXTS[line.code](line.vars || {}) : '') || String(line.text || '');
}

/** The codes these tables translate (test/i18n-leaks.test.mjs). */
export const SERVER_CODES = Object.freeze({ errors: Object.keys(TEXTS), log: Object.keys(LOG_TEXTS) });
