/**
 * dsh-moodboard — browser half.
 *
 * Registers a root global panel ("Moodboard") in the sidebar, its page in the
 * keyed `main` slot, and a compact composer control that inserts a style-guide
 * directive into the draft.
 *
 * Plain browser JavaScript loaded by the Harness module loader: the factory may
 * require only `react` and `react-dom`; no build step, no JSX, no third-party
 * modules.
 *
 * The Host half owns persistence and the HTTP API under `/moodboard`; this
 * module only calls it and renders the result. All state lives in one
 * module-level store shared by every mount.
 */

window.__ModuleLoader__.load({
  id: 'dsh-moodboard',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ReactDOM = require('react-dom')
    const { useState, useEffect, useRef, useMemo, useSyncExternalStore } = React
    /** `React.memo` when available (the verification harness's mini React has none). */
    const memo = typeof React.memo === 'function' ? React.memo : (component) => component

    // ---------------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------------

    const NS = 'moodboard'
    const API_ROOT = '/moodboard/api'
    const REORDER_PATH = '/moodboard/api/images/reorder'
    const BULK_PATH = '/moodboard/api/images/bulk'
    const TAGS_MERGE_PATH = '/moodboard/api/tags/merge'
    const REVISION_PATH = '/moodboard/api/revision'
    const IMPORT_PATH = '/moodboard/api/import'
    const SOURCES_PATH = '/moodboard/api/sources'
    const SETTINGS_PATH = '/moodboard/api/settings'
    const VERSION_PATH = '/moodboard/api/version'
    const PACKAGE_NAME = 'dsh-moodboard'
    /** How often the panel looks for board writes made outside this client. */
    const REVISION_POLL_MS = 3000
    /** A hung revision read must not stall the poll forever. */
    const REVISION_TIMEOUT_MS = 5000
    /**
     * While no Moodboard page is mounted the ticker still runs every
     * `REVISION_POLL_MS`, but only checks this often (the composer control only
     * needs the image and pin counts). Focus/visibility/online still check at once.
     */
    const IDLE_REVISION_POLL_MS = 30000
    /** Object URLs kept for thumbnails that are not currently on screen. */
    const IMAGE_URL_CACHE_LIMIT = 48
    /** Uploads at or under this size and `MAX_EDGE` are stored as-is (no re-encode). */
    const PASSTHROUGH_MAX_BYTES = 8 * 1024 * 1024
    /** Quiet, user-initiated star link shown in the panel header. */
    const STAR_SUITE_URL = 'https://github.com/Stijnus?tab=repositories&q=dsh'
    const MAX_FILE_BYTES = 25 * 1024 * 1024
    const MAX_EDGE = 1600
    const ENCODE_QUALITY = 0.85
    const MAX_IMAGES = 200
    const MAX_TAGS = 20
    const MAX_TAG_LENGTH = 48
    const MAX_NAME_LENGTH = 200
    const MAX_NOTES_LENGTH = 4000
    const MAX_SOURCE_URL_LENGTH = 2000
    const MAX_ERROR_CHARS = 320
    /** Intake limits mirrored from the Host contract, validated before the POST. */
    const MAX_IMPORT_URLS = 20
    const MAX_IMPORT_QUERY_LENGTH = 500
    const MAX_DISCOVER_LIMIT = 12
    const DEFAULT_DISCOVER_LIMIT = 6
    /** Only the first few item failures are listed; the rest stay a count. */
    const MAX_IMPORT_FAILURES_SHOWN = 4
    /** Shown in the Mobbin hint when the Host did not report its config path. */
    const IMPORT_CONFIG_PATH_FALLBACK = 'sources.json'
    const DRAG_ID_TYPE = 'application/x-moodboard-id'
    const TAG_SUGGESTIONS_ID = 'dsh-mb-tag-suggestions'
    const LIGHTBOX_FOCUSABLE =
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    // ---------------------------------------------------------------------------
    // Locale dictionaries (every visible string is addressed through these)
    // ---------------------------------------------------------------------------

    const DICTIONARIES = {
      en: {
        panel: 'Moodboard',
        reference: 'Moodboard',
        referenceEmpty: 'Add images to the moodboard first',
        referenceInsert: 'Insert the moodboard style-guide directive into the draft',
        referenceInserted: 'Moodboard directive inserted into the draft',
        insertFailed: 'Could not insert the directive into the draft.',
        agentDirective:
          'Use my Moodboard style guide ({count} pinned references). Call the moodboard tool with action="active" before designing UI, and match the pinned references\' typography, color palette, spacing, radius, iconography and component styling exactly.',

        imageCountOne: '1 image',
        imageCountMany: '{count} images',
        pinnedCountOne: '1 pinned',
        pinnedCountMany: '{count} pinned',
        addImages: 'Add images',
        copyBrief: 'Copy agent brief',
        starSuite: 'Star the suite',
        starSuiteTitle: 'Star the Stijnus DSH plugin suite on GitHub',
        copyingBrief: 'Copying…',
        briefCopied: 'Agent brief copied to the clipboard',
        briefEmpty: 'The board is empty — add images first.',
        copyFailed: 'Could not copy the agent brief: {message}',
        copyUnsupported: 'Clipboard access is unavailable in this browser.',

        pasteImage: 'Paste image',
        pastingImage: 'Pasting…',
        pasteHint: 'Paste an image with ⌘V / Ctrl+V anywhere on this page.',
        pasteUnsupported: 'Clipboard paste is unavailable in this browser.',
        pasteFailed: 'Could not read the clipboard: {message}',
        pasteNoImage: 'No image found on the clipboard.',
        pasteFileName: 'pasted-image-{index}.{ext}',

        retry: 'Retry',
        dismiss: 'Dismiss',

        dropHint: 'Drag image files anywhere on this page to add them.',
        dropZoneLabel: 'Moodboard upload area',
        dropOverlay: 'Drop images to add them',
        uploadsHeading: 'Uploads',
        clearUploads: 'Clear',
        uploadingFile: 'Adding {name}…',
        uploadDone: 'Added {name}',
        uploadFailed: '{name}: {message}',
        uploadComplete: 'Upload finished — {count} added.',
        uploadFinishedWithErrors: 'Upload finished — {count} failed.',
        boardFull: 'The moodboard already holds the maximum of 200 images.',
        fileNotImage: '{name} is not an image file.',
        fileTooLarge: '{name} is larger than 25 MB.',
        decodeFailed: 'Could not decode {name} as an image.',
        encodeFailed: 'Could not prepare {name} for upload.',

        activeGuide: 'Active style guide',
        activeGuideHint: 'The agent reads these images before designing UI.',
        activeGuideEmpty: 'Pin images to build the style guide the agent reads.',
        gallery: 'Gallery',
        filterLabel: 'Filter by tag',
        allTags: 'All',
        tagChip: '{tag} ({count})',
        noMatches: 'No images have this tag yet.',
        searchLabel: 'Search the gallery',
        searchPlaceholder: 'Search name, tags, notes, source…',
        searchClear: 'Clear search',
        searchResults: 'Showing {shown} of {total}',
        searchNoMatches: 'No images match your search.',
        showMore: 'Show more',
        showMoreLabel: 'Show more images',
        reorderHint: 'Drag a card to reorder the gallery.',
        reorderFilteredHint: 'Clear the tag filter to reorder the gallery.',
        reorderSearchHint: 'Clear the search to reorder the gallery.',
        reorderDone: 'Gallery order saved',
        reorderFailed: 'Could not reorder the gallery: {message}',

        emptyTitle: 'Your moodboard is empty',
        emptyBody:
          'Add reference images to capture the typography, palette, spacing and components you want the agent to match.',
        loading: 'Loading moodboard…',
        loadErrorTitle: 'Could not load the moodboard',
        loadErrorBody: 'Make sure the plugin Host is running, then try again.',
        loadFailed: 'Could not load the moodboard: {message}',
        networkError: 'Network request failed.',

        details: 'Image details',
        detailsFor: 'Details for {name}',
        selectImage: 'Select {name}',
        previewAlt: 'Preview of {name}',
        openSource: 'Open source link',
        closeDetails: 'Close details',
        lightboxTitle: 'Image preview',
        lightboxOpenLabel: 'Expand {name}',
        lightboxClose: 'Close preview',
        lightboxPrev: 'Previous image',
        lightboxNext: 'Next image',
        lightboxTags: 'Tags',
        lightboxNotes: 'Notes',
        lightboxSource: 'Source',

        name: 'Name',
        namePlaceholder: 'Image name',
        notes: 'Notes',
        notesPlaceholder: 'Colors, typography, spacing, radius, components, motion…',
        sourceUrl: 'Source URL',
        sourcePlaceholder: 'https://…',
        sourceHint: 'Only http and https links are kept.',
        tags: 'Tags',
        addTag: 'Add tag',
        tagPlaceholder: 'Type a tag and press Enter',
        tagRemove: 'Remove tag {tag}',
        tagTooLong: 'Tags must be 48 characters or fewer.',
        tagLimit: 'An image can have at most 20 tags.',
        tagDuplicate: 'That tag is already on this image.',
        tagEmpty: 'Enter a tag first.',

        pin: 'Pin',
        unpin: 'Unpin',
        pinName: 'Pin {name} to the style guide',
        unpinName: 'Unpin {name} from the style guide',
        pinnedBadge: 'Pinned',
        pinnedOn: 'Pinned {name} to the style guide',
        pinnedOff: 'Unpinned {name} from the style guide',
        pinFailed: 'Could not update the pin: {message}',
        pinSwitch: 'Use as a style-guide reference',

        selectionToolbar: 'Selection actions',
        selectionCount: '{count} selected',
        selectionHint: '⌘/Ctrl-click to add, Shift-click for a range, ⌘A selects all, Esc clears.',
        selectionCleared: 'Selection cleared',
        clearSelection: 'Clear selection',
        selectAll: 'Select all',
        selectAllLabel: 'Select all visible images',
        invert: 'Invert',
        bulkInvertLabel: 'Invert selection',
        selectionAll: 'Selected {count} images',
        selectionInverted: 'Selection inverted — {count} selected',
        bulkPinLabel: 'Pin selected images',
        bulkUnpinLabel: 'Unpin selected images',
        bulkPinned: 'Pinned selection ({count})',
        bulkUnpinned: 'Unpinned selection ({count})',
        bulkAddTagLabel: 'Add a tag to the selected images',
        bulkTagPlaceholder: 'Tag to add, then Enter',
        bulkTagged: 'Added tag “{tag}” to the selection ({count})',
        bulkRemoveLabel: 'Remove selected images',
        bulkConfirmQuestion: 'Remove the selected images ({count})?',
        bulkRemoved: 'Removed selection ({count})',
        bulkFailed: 'Bulk action failed: {message}',

        manageTags: 'Manage tags',
        moveLeft: 'Move left',
        moveRight: 'Move right',
        moveLeftLabel: 'Move {name} left',
        moveRightLabel: 'Move {name} right',
        reorderCancelled: 'Reorder cancelled',
        dropEnd: 'Drop to move to the end',
        shortcutsOpenLabel: 'Keyboard shortcuts',
        shortcutsTitle: 'Keyboard shortcuts',
        shortcutsClose: 'Close keyboard shortcuts',
        shortcutPaste: 'Paste images from the clipboard',
        shortcutSearch: 'Focus the gallery search',
        shortcutSelectAll: 'Select all visible images',
        shortcutInvert: 'Invert the selection',
        shortcutReorder: 'Move the focused card (no filter active)',
        shortcutLightbox: 'Previous / next in the lightbox',
        shortcutEscape: 'Clear the selection or close an overlay',
        shortcutHelp: 'Open this shortcuts list',
        tagMergeList: 'Tags on this board',
        tagMergeSelect: 'Select the tag {tag} to merge',
        tagMergeTo: 'New tag name',
        tagMergePlaceholder: 'Type the new tag name',
        tagMergeAction: 'Merge',
        tagMergeBusy: 'Merging…',
        tagMergeHint: 'The selected tag is replaced by the new name on every image.',
        tagMergeEmpty: 'There are no tags to manage yet.',
        tagMergeDone: 'Merged “{from}” into “{to}” — {count} updated.',
        tagMergeFailed: 'Could not merge tags: {message}',
        tagMergeClose: 'Close tag manager',
        tagMergeTitle: 'Merge tags',
        editDetails: 'Edit details',

        galleryDropHint: 'Drag images anywhere, or paste with ⌘V',
        emptyDragHint: 'or drop image files anywhere on this page',
        lightboxHint: '← → to browse · Esc to close',
        detailsKicker: 'Reference',
        historyClear: 'Dismiss upload messages',

        replace: 'Replace',
        replaceLabel: 'Replace {name}',
        replacing: 'Replacing {name}…',
        replaceBusy: 'Replacing…',
        replaceDone: 'Replaced {name}',
        replaceFailed: 'Could not replace {name}: {message}',

        remove: 'Remove',
        removeName: 'Remove {name}',
        confirm: 'Confirm',
        cancel: 'Cancel',
        confirmRemove: 'Remove “{name}” from the moodboard?',
        confirmRemoveQuestion: 'Remove this image?',
        removed: 'Removed {name}',
        removeFailed: 'Could not remove the image: {message}',
        imageGone: 'That image no longer exists; the board was refreshed.',

        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved',
        dirty: 'Unsaved changes',
        discardTitle: 'Discard unsaved changes?',
        discard: 'Discard changes',
        keepEditing: 'Keep editing',
        saveFailed: 'Could not save the image: {message}',

        copyMetadata: 'Copy tags & notes',
        pasteMetadata: 'Paste copied metadata',
        metadataCopied: 'Copied tags, notes and source',
        metadataPasted: 'Pasted tags, notes and source — save to apply',
        metadataPasteEmpty: 'Copy an image’s metadata first',

        addFromLink: 'Add from link',
        importTitle: 'Add references',
        importSubtitle: 'Paste public links, or search Mobbin and Are.na.',
        importLinkCount: '{count} / {max} links',
        importPinHint: 'Pinned references become the active style guide.',
        pinSwitchHint: 'The agent reads these pinned images before designing UI.',
        styleGuideBadge: 'Style guide',
        sectionDetails: 'Details',
        sectionStyleGuide: 'Style guide',
        sectionManage: 'Manage',
        metadataLabel: 'Metadata',
        importClose: 'Close import dialog',
        importModeLabel: 'Import mode',
        importTabLink: 'From links',
        importTabDiscover: 'Discover',
        importLinkLabel: 'Links (one per line)',
        importLinkPlaceholder: 'https://example.com/design\nhttps://example.com/case-study',
        importLinkHint: '1–20 public page or image links. Each page contributes its preview image.',
        importSourcesLabel: 'Source',
        importSourcesLoading: 'Loading sources…',
        importSourcesFailed: 'Could not load the import sources: {message}',
        importNoSources: 'No search source is available right now. Use “From links” instead.',
        importMobbinUnavailable: 'Mobbin needs a Team/Enterprise API key. Set MOBBIN_API_KEY or add the key to {path}.',
        importDiscoverQuery: 'Search query',
        importDiscoverQueryPlaceholder: 'e.g. checkout paywall',
        importDiscoverPlatform: 'Platform',
        importPlatformIos: 'iOS',
        importPlatformWeb: 'Web',
        importDiscoverLimit: 'Results',
        importDiscoverHint: 'The plugin Host searches the source and adds the image previews.',
        importPin: 'Pin imported references',
        importSubmitLinks: 'Add references',
        importSubmitDiscover: 'Search & add',
        importSubmitting: 'Importing…',
        importNeedLinks: 'Add at least one link.',
        importTooManyLinks: 'Add at most 20 links.',
        importNeedQuery: 'Enter a search query.',
        importQueryTooLong: 'The search query must be 500 characters or fewer.',
        importLimitInvalid: 'Choose between 1 and 12 results.',
        importFailed: 'Could not import references: {message}',
        importResultsTitle: 'Import results',
        importAddedCount: 'Added {count}',
        importDuplicateCount: 'Already on board {count}',
        importFailedCount: 'Failed {count}',
        importNoFailures: 'No failures.',
        importMoreFailures: '+{count} more failures',
        importFailure: '{input} — {message}',
        importUnknownFailure: 'Unknown error.',
        importCopyWorkflow: 'Copy workflow',
        importCopyingWorkflow: 'Copying…',
        importWorkflowCopied: 'Workflow copied to the clipboard',
        importWorkflowUnavailable: 'The workflow text is not available yet.',
        importWorkflowCopyFailed: 'Could not copy the workflow: {message}',
        importDone: 'Close',

        summary: 'Mobbin API key, inspiration source status, and version status.',
        settingsTitle: 'Inspiration sources',
        settingsLoading: 'Loading settings…',
        settingsLoadFailed: 'Could not load the settings: {message}',
        settingsSaveFailed: 'Could not save the settings: {message}',
        settingsMobbinLabel: 'Mobbin API key',
        settingsMobbinPlaceholder: 'Paste your Mobbin Team/Enterprise API key',
        settingsMobbinHint: 'Stored in {path}. The MOBBIN_API_KEY environment variable wins over the file.',
        settingsMobbinEnvNote: 'MOBBIN_API_KEY is set in the environment and takes precedence over the saved key.',
        settingsConfiguredEnv: 'Connected via MOBBIN_API_KEY',
        settingsConfiguredFile: 'Connected from the saved file',
        settingsNotConfigured: 'Not configured — Mobbin search is disabled.',
        settingsArenaNote: 'Are.na and link capture work without a key.',
        settingsEmptyHint: 'Saving an empty field removes the saved key.',
        settingsSave: 'Save key',
        settingsSaving: 'Saving…',
        settingsSaved: 'Mobbin key saved.',
        settingsCleared: 'Saved Mobbin key removed.',
        versionTitle: 'Version information',
        versionRailTitle: 'Latest release',
        versionCheck: 'Check again',
        versionChecking: 'Checking…',
        versionUpToDate: 'Up to date',
        versionAvailable: 'Update available: {version}',
        versionAhead: 'Ahead of npm',
        versionAheadDetail: 'This local copy ({current}) is newer than the latest release ({latest}).',
        versionUnpublished: 'Not published on npm',
        versionUnpublishedDetail: 'There is no release to compare with this build.',
        versionUnreachable: 'Couldn’t check for updates',
        versionUnreachableDetail: 'The npm registry could not be reached. Try again later.',
        versionUnknown: 'Couldn’t compare versions',
        versionUnknownDetail: 'Installed {current}, latest {latest}.',
        versionLastChecked: 'Last checked at {time}',
        versionCurrent: 'Current version',
        versionLatest: 'Latest version',
        versionRelease: 'View release',
        versionLinkedNote: 'This copy is linked from a local folder. Update its git checkout to pick up a new release.',
      },
      zh: {
        panel: '灵感板',
        reference: '灵感板',
        referenceEmpty: '请先向灵感板添加图片',
        referenceInsert: '将灵感板风格指南指令插入草稿',
        referenceInserted: '已将灵感板指令插入草稿',
        insertFailed: '无法将指令插入草稿。',
        agentDirective:
          '请使用我的灵感板风格指南（{count} 张已钉选参考图）。在设计界面之前，调用 moodboard 工具并传入 action="active"，然后严格匹配这些参考图的字体排印、配色、间距、圆角、图标和组件样式。',

        imageCountOne: '1 张图片',
        imageCountMany: '{count} 张图片',
        pinnedCountOne: '1 张已钉选',
        pinnedCountMany: '{count} 张已钉选',
        addImages: '添加图片',
        copyBrief: '复制代理摘要',
        starSuite: '为插件套件点星',
        starSuiteTitle: '在 GitHub 上为 Stijnus 的 DSH 插件套件点星',
        copyingBrief: '复制中…',
        briefCopied: '已将代理摘要复制到剪贴板',
        briefEmpty: '灵感板为空——请先添加图片。',
        copyFailed: '无法复制代理摘要：{message}',
        copyUnsupported: '当前浏览器无法访问剪贴板。',

        pasteImage: '粘贴图片',
        pastingImage: '粘贴中…',
        pasteHint: '在本页任意位置按 ⌘V / Ctrl+V 即可粘贴图片。',
        pasteUnsupported: '当前浏览器不支持从剪贴板粘贴。',
        pasteFailed: '无法读取剪贴板：{message}',
        pasteNoImage: '剪贴板中没有图片。',
        pasteFileName: '粘贴的图片-{index}.{ext}',

        retry: '重试',
        dismiss: '关闭',

        dropHint: '将图片文件拖到本页任意位置即可添加。',
        dropZoneLabel: '灵感板上传区域',
        dropOverlay: '松开以添加图片',
        uploadsHeading: '上传',
        clearUploads: '清除',
        uploadingFile: '正在添加 {name}…',
        uploadDone: '已添加 {name}',
        uploadFailed: '{name}：{message}',
        uploadComplete: '上传完成，已添加 {count} 张。',
        uploadFinishedWithErrors: '上传完成，{count} 个失败。',
        boardFull: '灵感板已达到 200 张图片的上限。',
        fileNotImage: '{name} 不是图片文件。',
        fileTooLarge: '{name} 超过 25 MB。',
        decodeFailed: '无法将 {name} 解码为图片。',
        encodeFailed: '无法准备上传 {name}。',

        activeGuide: '当前风格指南',
        activeGuideHint: '代理在设计界面之前会读取这些图片。',
        activeGuideEmpty: '钉选图片以构建代理读取的风格指南。',
        gallery: '图片库',
        filterLabel: '按标签筛选',
        allTags: '全部',
        tagChip: '{tag}（{count}）',
        noMatches: '还没有图片使用这个标签。',
        searchLabel: '搜索图片库',
        searchPlaceholder: '搜索名称、标签、备注、来源…',
        searchClear: '清除搜索',
        searchResults: '显示 {shown} / {total} 张',
        searchNoMatches: '没有与搜索匹配的图片。',
        showMore: '显示更多',
        showMoreLabel: '显示更多图片',
        reorderHint: '拖动卡片即可调整图片库顺序。',
        reorderFilteredHint: '清除标签筛选后即可调整图片库顺序。',
        reorderSearchHint: '清除搜索后即可调整图片库顺序。',
        reorderDone: '已保存图片库顺序',
        reorderFailed: '无法调整图片库顺序：{message}',

        emptyTitle: '灵感板还是空的',
        emptyBody: '添加参考图片，记录你希望代理匹配的字体排印、配色、间距和组件。',
        loading: '正在加载灵感板…',
        loadErrorTitle: '无法加载灵感板',
        loadErrorBody: '请确认插件 Host 正在运行，然后重试。',
        loadFailed: '无法加载灵感板：{message}',
        networkError: '网络请求失败。',

        details: '图片详情',
        detailsFor: '{name} 的详情',
        selectImage: '选择 {name}',
        previewAlt: '{name} 的预览',
        openSource: '打开来源链接',
        closeDetails: '关闭详情',
        lightboxTitle: '图片预览',
        lightboxOpenLabel: '放大查看 {name}',
        lightboxClose: '关闭预览',
        lightboxPrev: '上一张图片',
        lightboxNext: '下一张图片',
        lightboxTags: '标签',
        lightboxNotes: '备注',
        lightboxSource: '来源',

        name: '名称',
        namePlaceholder: '图片名称',
        notes: '备注',
        notesPlaceholder: '配色、字体排印、间距、圆角、组件、动效…',
        sourceUrl: '来源链接',
        sourcePlaceholder: 'https://…',
        sourceHint: '仅保留 http 和 https 链接。',
        tags: '标签',
        addTag: '添加标签',
        tagPlaceholder: '输入标签后按回车',
        tagRemove: '移除标签 {tag}',
        tagTooLong: '标签不能超过 48 个字符。',
        tagLimit: '每张图片最多 20 个标签。',
        tagDuplicate: '该标签已在这张图片上。',
        tagEmpty: '请先输入标签。',

        pin: '钉选',
        unpin: '取消钉选',
        pinName: '将 {name} 钉选到风格指南',
        unpinName: '将 {name} 从风格指南中取消钉选',
        pinnedBadge: '已钉选',
        pinnedOn: '已将 {name} 钉选到风格指南',
        pinnedOff: '已将 {name} 从风格指南中取消钉选',
        pinFailed: '无法更新钉选状态：{message}',
        pinSwitch: '用作风格指南参考',

        selectionToolbar: '所选图片操作',
        selectionCount: '已选择 {count} 张',
        selectionHint: '⌘/Ctrl 点击可多选，Shift 点击选择范围，⌘A 全选，Esc 清除选择。',
        selectionCleared: '已清除选择',
        clearSelection: '清除选择',
        selectAll: '全选',
        selectAllLabel: '选择所有当前显示的图片',
        invert: '反选',
        bulkInvertLabel: '反选当前选择',
        selectionAll: '已选择 {count} 张图片',
        selectionInverted: '已反选，当前选择 {count} 张',
        bulkPinLabel: '钉选所选图片',
        bulkUnpinLabel: '取消钉选所选图片',
        bulkPinned: '已钉选所选图片（{count}）',
        bulkUnpinned: '已取消钉选所选图片（{count}）',
        bulkAddTagLabel: '为所选图片添加标签',
        bulkTagPlaceholder: '输入要添加的标签后按回车',
        bulkTagged: '已为所选图片添加标签“{tag}”（{count}）',
        bulkRemoveLabel: '移除所选图片',
        bulkConfirmQuestion: '移除所选的图片（{count} 张）？',
        bulkRemoved: '已移除所选图片（{count}）',
        bulkFailed: '批量操作失败：{message}',

        manageTags: '管理标签',
        moveLeft: '左移',
        moveRight: '右移',
        moveLeftLabel: '将 {name} 左移',
        moveRightLabel: '将 {name} 右移',
        reorderCancelled: '已取消排序',
        dropEnd: '拖到此处移到末尾',
        shortcutsOpenLabel: '键盘快捷键',
        shortcutsTitle: '键盘快捷键',
        shortcutsClose: '关闭快捷键列表',
        shortcutPaste: '从剪贴板粘贴图片',
        shortcutSearch: '聚焦图片库搜索',
        shortcutSelectAll: '全选当前显示的图片',
        shortcutInvert: '反选',
        shortcutReorder: '移动当前聚焦的卡片（无筛选时）',
        shortcutLightbox: '在预览中切换上一张 / 下一张',
        shortcutEscape: '清除选择或关闭浮层',
        shortcutHelp: '打开本快捷键列表',
        tagMergeList: '灵感板上的标签',
        tagMergeSelect: '选择要合并的标签 {tag}',
        tagMergeTo: '新标签名称',
        tagMergePlaceholder: '输入新的标签名称',
        tagMergeAction: '合并',
        tagMergeBusy: '合并中…',
        tagMergeHint: '所选标签会在所有图片上被新名称替换。',
        tagMergeEmpty: '还没有可管理的标签。',
        tagMergeDone: '已将“{from}”合并到“{to}”——已更新 {count}。',
        tagMergeFailed: '无法合并标签：{message}',
        tagMergeClose: '关闭标签管理',
        tagMergeTitle: '合并标签',
        editDetails: '编辑详情',

        galleryDropHint: '将图片拖到任意位置，或按 ⌘V 粘贴',
        emptyDragHint: '也可以将图片文件拖到本页任意位置',
        lightboxHint: '← → 浏览 · Esc 关闭',
        detailsKicker: '参考图',
        historyClear: '清除上传消息',

        replace: '替换',
        replaceLabel: '替换 {name}',
        replacing: '正在替换 {name}…',
        replaceBusy: '替换中…',
        replaceDone: '已替换 {name}',
        replaceFailed: '无法替换 {name}：{message}',

        remove: '移除',
        removeName: '移除 {name}',
        confirm: '确认',
        cancel: '取消',
        confirmRemove: '从灵感板中移除“{name}”？',
        confirmRemoveQuestion: '移除这张图片？',
        removed: '已移除 {name}',
        removeFailed: '无法移除图片：{message}',
        imageGone: '该图片已不存在，灵感板已刷新。',

        save: '保存',
        saving: '保存中…',
        saved: '已保存',
        dirty: '有未保存的更改',
        discardTitle: '放弃未保存的更改？',
        discard: '放弃更改',
        keepEditing: '继续编辑',
        saveFailed: '无法保存图片：{message}',

        copyMetadata: '复制标签和备注',
        pasteMetadata: '粘贴已复制的元数据',
        metadataCopied: '已复制标签、备注和来源',
        metadataPasted: '已粘贴标签、备注和来源——保存后生效',
        metadataPasteEmpty: '请先复制一张图片的元数据',

        addFromLink: '从链接添加',
        importTitle: '添加参考图',
        importSubtitle: '粘贴公开链接，或搜索 Mobbin 与 Are.na。',
        importLinkCount: '{count} / {max} 个链接',
        importPinHint: '钉选后，导入的参考图会成为当前风格指南。',
        pinSwitchHint: '代理在设计界面之前会读取这些已钉选的图片。',
        styleGuideBadge: '风格指南',
        sectionDetails: '详情',
        sectionStyleGuide: '风格指南',
        sectionManage: '管理',
        metadataLabel: '元数据',
        importClose: '关闭导入对话框',
        importModeLabel: '导入方式',
        importTabLink: '从链接',
        importTabDiscover: '发现',
        importLinkLabel: '链接（每行一个）',
        importLinkPlaceholder: 'https://example.com/design\nhttps://example.com/case-study',
        importLinkHint: '1–20 个公开页面或图片链接。每个页面会取其预览图。',
        importSourcesLabel: '来源',
        importSourcesLoading: '正在加载来源…',
        importSourcesFailed: '无法加载导入来源：{message}',
        importNoSources: '当前没有可用的搜索来源。请改用“从链接”。',
        importMobbinUnavailable: 'Mobbin 需要 Team/Enterprise API 密钥。请设置 MOBBIN_API_KEY，或将密钥添加到 {path}。',
        importDiscoverQuery: '搜索关键词',
        importDiscoverQueryPlaceholder: '例如：checkout paywall',
        importDiscoverPlatform: '平台',
        importPlatformIos: 'iOS',
        importPlatformWeb: 'Web',
        importDiscoverLimit: '结果数量',
        importDiscoverHint: '插件 Host 会在该来源中搜索，并添加图片预览。',
        importPin: '钉选导入的参考图',
        importSubmitLinks: '添加参考图',
        importSubmitDiscover: '搜索并添加',
        importSubmitting: '导入中…',
        importNeedLinks: '请至少添加一个链接。',
        importTooManyLinks: '最多添加 20 个链接。',
        importNeedQuery: '请输入搜索关键词。',
        importQueryTooLong: '搜索关键词不能超过 500 个字符。',
        importLimitInvalid: '请选择 1 到 12 个结果。',
        importFailed: '无法导入参考图：{message}',
        importResultsTitle: '导入结果',
        importAddedCount: '已添加 {count}',
        importDuplicateCount: '已在灵感板 {count}',
        importFailedCount: '失败 {count}',
        importNoFailures: '没有失败项。',
        importMoreFailures: '另有 {count} 个失败',
        importFailure: '{input} — {message}',
        importUnknownFailure: '未知错误。',
        importCopyWorkflow: '复制工作流',
        importCopyingWorkflow: '复制中…',
        importWorkflowCopied: '工作流已复制到剪贴板',
        importWorkflowUnavailable: '工作流文本尚不可用。',
        importWorkflowCopyFailed: '无法复制工作流：{message}',
        importDone: '关闭',

        summary: 'Mobbin API 密钥、灵感来源状态与版本状态。',
        settingsTitle: '灵感来源',
        settingsLoading: '正在加载设置…',
        settingsLoadFailed: '无法加载设置：{message}',
        settingsSaveFailed: '无法保存设置：{message}',
        settingsMobbinLabel: 'Mobbin API 密钥',
        settingsMobbinPlaceholder: '粘贴 Mobbin Team/Enterprise API 密钥',
        settingsMobbinHint: '保存在 {path}。环境变量 MOBBIN_API_KEY 的优先级高于该文件。',
        settingsMobbinEnvNote: '已设置环境变量 MOBBIN_API_KEY，它会覆盖已保存的密钥。',
        settingsConfiguredEnv: '已通过 MOBBIN_API_KEY 连接',
        settingsConfiguredFile: '已通过保存的文件连接',
        settingsNotConfigured: '未配置——Mobbin 搜索已禁用。',
        settingsArenaNote: 'Are.na 与链接收录无需密钥即可使用。',
        settingsEmptyHint: '保存空字段会移除已保存的密钥。',
        settingsSave: '保存密钥',
        settingsSaving: '保存中…',
        settingsSaved: '已保存 Mobbin 密钥。',
        settingsCleared: '已移除保存的 Mobbin 密钥。',
        versionTitle: '版本信息',
        versionRailTitle: '最新发布',
        versionCheck: '重新检查',
        versionChecking: '正在检查…',
        versionUpToDate: '已是最新版本',
        versionAvailable: '有新版本：{version}',
        versionAhead: '领先于 npm 版本',
        versionAheadDetail: '本地副本（{current}）比最新发布版本（{latest}）更新。',
        versionUnpublished: '尚未发布到 npm',
        versionUnpublishedDetail: '没有可与此构建比较的发布版本。',
        versionUnreachable: '无法检查更新',
        versionUnreachableDetail: '无法连接 npm registry，请稍后重试。',
        versionUnknown: '无法比较版本',
        versionUnknownDetail: '已安装 {current}，最新 {latest}。',
        versionLastChecked: '上次检查于 {time}',
        versionCurrent: '当前版本',
        versionLatest: '最新版本',
        versionRelease: '查看发布',
        versionLinkedNote: '此副本从本地文件夹链接。请更新其 git 检出以获取新版本。',
      },
    }

    // ---------------------------------------------------------------------------
    // Small helpers
    // ---------------------------------------------------------------------------

    /** Set once from `ctx.locale.bind(NS)` in apply(); store code translates through it. */
    let activeTranslate = (key) => key

    /** Translate a store-level string (components prefer their injected `t`). */
    function msg(key, params) {
      if (params === undefined) return activeTranslate(key)
      return activeTranslate(key, params)
    }

    function createError(message, code) {
      const error = new Error(message)
      error.code = code
      return error
    }

    function errorCode(error) {
      if (error === null || error === undefined) return ''
      return typeof error.code === 'string' ? error.code : ''
    }

    function messageOf(error) {
      if (error instanceof Error && typeof error.message === 'string' && error.message !== '') {
        return error.message.length > MAX_ERROR_CHARS ? `${error.message.slice(0, MAX_ERROR_CHARS)}…` : error.message
      }
      if (typeof error === 'string' && error !== '') return error
      return msg('networkError')
    }

    function stringOr(value, fallback) {
      return typeof value === 'string' ? value : fallback
    }

    function finiteOr(value, fallback) {
      return typeof value === 'number' && Number.isFinite(value) ? value : fallback
    }

    function isHttpUrl(value) {
      if (typeof value !== 'string' || value === '') return false
      try {
        const parsed = new URL(value)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      } catch (error) {
        return false
      }
    }

    /**
     * Split the import textarea into URL candidates. Newlines and whitespace both
     * separate links; blank duplicates are dropped so a pasted list counts once.
     * Item-level validation (scheme, safety) stays on the Host.
     */
    function parseImportUrls(text) {
      if (typeof text !== 'string') return []
      const trimmed = text.trim()
      if (trimmed === '') return []
      const seen = new Set()
      const urls = []
      for (const token of trimmed.split(/\s+/)) {
        if (token === '' || seen.has(token)) continue
        seen.add(token)
        urls.push(token)
      }
      return urls
    }

    /** One import failure line: `<input> — <message>`, both Host-supplied. */
    function importFailureText(t, failure) {
      const row = failure !== null && typeof failure === 'object' ? failure : {}
      const input = typeof row.input === 'string' ? row.input : ''
      const message =
        typeof row.message === 'string' && row.message !== '' ? row.message : t('importUnknownFailure')
      return input === '' ? message : t('importFailure', { input, message })
    }

    function imageCountText(t, count) {
      return count === 1 ? t('imageCountOne') : t('imageCountMany', { count })
    }

    function pinnedCountText(t, count) {
      return count === 1 ? t('pinnedCountOne') : t('pinnedCountMany', { count })
    }

    function getTranslator(props) {
      return typeof props.t === 'function' ? props.t : msg
    }

    function isImageType(type) {
      return typeof type === 'string' && type.indexOf('image/') === 0
    }

    /** True when paste/selection shortcuts should be left to the focused field. */
    function isEditableTarget(target) {
      if (target === null || target === undefined || typeof target !== 'object') return false
      const tagName = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : ''
      if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') return true
      if (target.isContentEditable === true) return true
      if (typeof target.closest === 'function') {
        try {
          if (target.closest('[contenteditable="true"], [role="textbox"]') !== null) return true
        } catch (error) {
          // A detached or exotic node cannot be inspected; treat it as safe.
        }
      }
      return false
    }

    function extensionForMime(type) {
      if (typeof type !== 'string') return 'png'
      const slash = type.indexOf('/')
      if (slash === -1) return 'png'
      const subtype = type
        .slice(slash + 1)
        .split('+')[0]
        .replace(/[^a-z0-9]/gi, '')
        .toLowerCase()
      return subtype === '' ? 'png' : subtype
    }

    /** Image files carried by a `paste` event's clipboardData (files, then items). */
    function clipboardImageFiles(clipboardData) {
      const files = []
      if (clipboardData === null || clipboardData === undefined) return files
      try {
        const list = clipboardData.files
        if (list !== null && list !== undefined && typeof list.length === 'number') {
          for (let index = 0; index < list.length; index += 1) {
            const file = list[index]
            if (file !== null && file !== undefined && isImageType(file.type)) files.push(file)
          }
        }
      } catch (error) {
        // Fall through to clipboard items.
      }
      if (files.length > 0) return files
      try {
        const items = clipboardData.items
        if (items !== null && items !== undefined && typeof items.length === 'number') {
          for (let index = 0; index < items.length; index += 1) {
            const item = items[index]
            if (item === null || item === undefined || item.kind !== 'file' || !isImageType(item.type)) continue
            if (typeof item.getAsFile !== 'function') continue
            const file = item.getAsFile()
            if (file !== null && file !== undefined) files.push(file)
          }
        }
      } catch (error) {
        // Nothing readable on this clipboard.
      }
      return files
    }

    /**
     * Read image blobs through the async Clipboard API (`navigator.clipboard.read`).
     * Throws with code `paste-unsupported` when the API is missing; otherwise the
     * caller shows the localized read error.
     */
    async function readClipboardImageFiles(t) {
      const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
      if (clipboard === undefined || clipboard === null || typeof clipboard.read !== 'function') {
        throw createError(t('pasteUnsupported'), 'paste-unsupported')
      }
      const items = await clipboard.read()
      const files = []
      if (!Array.isArray(items)) return files
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index]
        if (item === null || item === undefined || !Array.isArray(item.types)) continue
        for (const type of item.types) {
          if (!isImageType(type) || typeof item.getType !== 'function') continue
          let blob = null
          try {
            blob = await item.getType(type)
          } catch (error) {
            continue
          }
          if (blob === null || blob === undefined) continue
          const name = t('pasteFileName', { index: files.length + 1, ext: extensionForMime(type) })
          try {
            files.push(new File([blob], name, { type }))
          } catch (error) {
            // Older engines have no File constructor; the blob still uploads.
            files.push(blob)
          }
          break
        }
      }
      return files
    }

    // ---------------------------------------------------------------------------
    // Board normalization
    // ---------------------------------------------------------------------------

    function computeTagCounts(images) {
      const counts = {}
      for (const image of images) {
        for (const tag of image.tags) {
          counts[tag] = Number.isFinite(counts[tag]) ? counts[tag] + 1 : 1
        }
      }
      return counts
    }

    /**
     * Gallery order is the manual `order` field only. Pinned images keep their
     * card position (the pinned badge and the active strip are what mark them);
     * this keeps drag-to-reorder stable across pin/unpin changes.
     */
    function sortImages(images) {
      return images.slice().sort((left, right) => {
        if (left.order !== right.order) return left.order - right.order
        const created = String(left.createdAt).localeCompare(String(right.createdAt))
        if (created !== 0) return created
        return String(left.id).localeCompare(String(right.id))
      })
    }

    /**
     * Case-insensitive substring match over every user-visible field of an
     * image. `needle` is expected to be already trimmed and lower-cased.
     */
    function matchesSearch(image, needle) {
      if (needle === '') return true
      const haystack = [image.name, image.tags.join(' '), image.notes, image.sourceUrl, image.id]
      for (const value of haystack) {
        if (String(value).toLowerCase().indexOf(needle) !== -1) return true
      }
      return false
    }

    function normalizeImage(raw) {
      if (raw === null || typeof raw !== 'object') return null
      const id = typeof raw.id === 'string' && raw.id !== '' ? raw.id : ''
      if (id === '') return null
      const tags = []
      if (Array.isArray(raw.tags)) {
        for (const tag of raw.tags) {
          if (typeof tag !== 'string') continue
          const trimmed = tag.trim()
          if (trimmed === '' || trimmed.length > MAX_TAG_LENGTH) continue
          if (tags.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) continue
          tags.push(trimmed)
          if (tags.length >= MAX_TAGS) break
        }
      }
      let name = stringOr(raw.name, '').trim()
      if (name === '') name = 'image'
      name = name.slice(0, MAX_NAME_LENGTH)
      return {
        id,
        name,
        tags,
        notes: stringOr(raw.notes, ''),
        sourceUrl: isHttpUrl(stringOr(raw.sourceUrl, '')) ? stringOr(raw.sourceUrl, '') : '',
        pinned: raw.pinned === true,
        order: finiteOr(raw.order, 0),
        createdAt: stringOr(raw.createdAt, ''),
        updatedAt: stringOr(raw.updatedAt, ''),
        mediaType: stringOr(raw.mediaType, ''),
        bytes: finiteOr(raw.bytes, 0),
        width: finiteOr(raw.width, 0),
        height: finiteOr(raw.height, 0),
        imageUrl:
          typeof raw.imageUrl === 'string' && raw.imageUrl !== ''
            ? raw.imageUrl
            : `/moodboard/image/${encodeURIComponent(id)}`,
      }
    }

    function normalizeBoard(raw) {
      const board = raw !== null && typeof raw === 'object' ? raw : {}
      const images = []
      if (Array.isArray(board.images)) {
        for (const entry of board.images) {
          const image = normalizeImage(entry)
          if (image !== null) images.push(image)
        }
      }
      const sorted = sortImages(images)
      const pinned = []
      for (const image of sorted) {
        if (image.pinned) pinned.push(image.id)
      }
      const tagCounts = computeTagCounts(sorted)
      let allTags = []
      if (Array.isArray(board.allTags)) {
        for (const tag of board.allTags) {
          if (typeof tag === 'string' && tag !== '' && allTags.indexOf(tag) === -1) allTags.push(tag)
        }
      }
      if (allTags.length === 0) allTags = Object.keys(tagCounts)
      return {
        version: finiteOr(board.version, 1),
        updatedAt: typeof board.updatedAt === 'string' ? board.updatedAt : null,
        images: sorted,
        allTags,
        tagCounts,
        pinned,
      }
    }

    function countForTag(board, tag) {
      const value = board.tagCounts[tag]
      return Number.isFinite(value) ? value : 0
    }

    function imageKey(image) {
      return `${image.id}|${image.imageUrl}`
    }

    // ---------------------------------------------------------------------------
    // Image blob cache (one object URL per image revision, revoked on disposal)
    // ---------------------------------------------------------------------------

    const imageUrlCache = new Map()
    const imageUrlInflight = new Map()
    /** Mounted consumers per cache key; only unused entries are evicted. */
    const imageUrlUsers = new Map()
    let liveImageKeys = new Set()
    let disposed = false
    /** Card to focus after a keyboard reorder refresh re-renders the gallery. */
    let pendingCardFocusId = null

    function retainImageUrl(key) {
      imageUrlUsers.set(key, (imageUrlUsers.get(key) || 0) + 1)
    }

    function releaseImageUrl(key) {
      const count = (imageUrlUsers.get(key) || 0) - 1
      if (count > 0) imageUrlUsers.set(key, count)
      else imageUrlUsers.delete(key)
      trimImageUrlCache()
    }

    /**
     * Revoke the least recently used object URLs that no mounted thumbnail
     * uses once the cache grows past `IMAGE_URL_CACHE_LIMIT`. Re-showing an
     * evicted image refetches it from the browser's HTTP cache (the image URL is
     * versioned and served `immutable`), so memory stays bounded on big boards.
     */
    function trimImageUrlCache() {
      if (imageUrlCache.size <= IMAGE_URL_CACHE_LIMIT) return
      for (const [key, objectUrl] of Array.from(imageUrlCache)) {
        if (imageUrlCache.size <= IMAGE_URL_CACHE_LIMIT) break
        if (imageUrlUsers.has(key)) continue
        try {
          URL.revokeObjectURL(objectUrl)
        } catch (error) {
          // Already revoked.
        }
        imageUrlCache.delete(key)
      }
    }

    function loadImageUrl(key, url) {
      const cached = imageUrlCache.get(key)
      if (cached !== undefined) {
        // Map order is the LRU order: a hit moves the entry to the end.
        imageUrlCache.delete(key)
        imageUrlCache.set(key, cached)
        return Promise.resolve(cached)
      }
      const pending = imageUrlInflight.get(key)
      if (pending !== undefined) return pending
      const promise = (async () => {
        try {
          const response = await fetch(url, { credentials: 'same-origin' })
          if (!response.ok) throw createError(`HTTP ${response.status}`, 'image-load')
          const blob = await response.blob()
          const objectUrl = URL.createObjectURL(blob)
          if (disposed || !liveImageKeys.has(key)) {
            URL.revokeObjectURL(objectUrl)
            throw createError('disposed', 'image-load')
          }
          imageUrlCache.set(key, objectUrl)
          trimImageUrlCache()
          return objectUrl
        } finally {
          imageUrlInflight.delete(key)
        }
      })()
      imageUrlInflight.set(key, promise)
      return promise
    }

    function disposeImageUrls() {
      disposed = true
      for (const objectUrl of imageUrlCache.values()) {
        try {
          URL.revokeObjectURL(objectUrl)
        } catch (error) {
          // Revoking an already-revoked URL is harmless.
        }
      }
      imageUrlCache.clear()
      imageUrlInflight.clear()
      imageUrlUsers.clear()
    }

    function useImageUrl(image, enabled = true) {
      const key = image === null || image === undefined ? '' : imageKey(image)
      const active = enabled !== false
      const [url, setUrl] = useState(() => (key === '' || !active ? '' : imageUrlCache.get(key) || ''))
      useEffect(() => {
        if (key === '' || !active) {
          // An inactive (scrolled away) thumbnail drops its reference so the
          // cache may evict and revoke it.
          setUrl('')
          return undefined
        }
        retainImageUrl(key)
        let cancelled = false
        const cached = imageUrlCache.get(key)
        if (cached !== undefined) {
          setUrl(cached)
        } else {
          setUrl('')
          loadImageUrl(key, image.imageUrl)
            .then((objectUrl) => {
              if (!cancelled) setUrl(objectUrl)
            })
            .catch(() => {
              if (!cancelled) setUrl('')
            })
        }
        return () => {
          cancelled = true
          releaseImageUrl(key)
        }
      }, [key, active])
      return url
    }

    /**
     * Track whether an element is near the viewport. Once visible it stays
     * visible (used by the load-more sentinel).
     * @returns `[ref, inView]`; without IntersectionObserver it is always true.
     */
    function useInView(enabled) {
      const [inView, setInView] = useState(() => enabled !== true)
      const ref = useRef(null)
      useEffect(() => {
        if (enabled !== true) {
          setInView(true)
          return undefined
        }
        if (inView) return undefined
        const node = ref.current
        if (node === null || node === undefined || typeof IntersectionObserver !== 'function') {
          setInView(true)
          return undefined
        }
        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                setInView(true)
                observer.disconnect()
                break
              }
            }
          },
          { rootMargin: '400px 0px' },
        )
        observer.observe(node)
        return () => observer.disconnect()
      }, [enabled, inView])
      return [ref, inView]
    }

    /** Image revisions whose direct URL failed to load; they use the blob path. */
    const directLoadFailed = new Set()

    /**
     * The `src` for one image plus an `onError` handler. Images load straight
     * from their versioned `imageUrl` (the owner session cookie authorizes
     * same-origin image requests, the response is `immutable`, so the browser
     * caches, lazy-loads, decodes and evicts them itself). If a direct load
     * fails (a host that does not admit cookie-only image requests), that image
     * revision falls back to the authenticated `fetch` + object-URL path.
     */
    function useImageSource(image) {
      const key = image === null || image === undefined ? '' : imageKey(image)
      const [useBlob, setUseBlob] = useState(() => key !== '' && directLoadFailed.has(key))
      useEffect(() => {
        setUseBlob(key !== '' && directLoadFailed.has(key))
      }, [key])
      const blobUrl = useImageUrl(image, useBlob)
      const src = key === '' ? '' : useBlob ? blobUrl : image.imageUrl
      const onError = () => {
        if (key === '' || useBlob) return
        directLoadFailed.add(key)
        setUseBlob(true)
      }
      return { src, onError }
    }

    /** Cards rendered before the scroll sentinel loads the next page. */
    const GALLERY_PAGE_SIZE = 36

    // ---------------------------------------------------------------------------
    // HTTP helpers
    // ---------------------------------------------------------------------------

    function readErrorPayload(payload, status) {
      if (payload !== null && typeof payload === 'object') {
        const error = payload.error
        if (error !== null && typeof error === 'object' && typeof error.message === 'string' && error.message !== '') {
          return { message: error.message, code: typeof error.code === 'string' ? error.code : '' }
        }
      }
      return { message: `HTTP ${status}`, code: '' }
    }

    async function requestJson(path, options) {
      const settings = options === undefined || options === null ? {} : options
      const init = {
        method: typeof settings.method === 'string' ? settings.method : 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      }
      if (settings.headers !== undefined && settings.headers !== null) {
        for (const name of Object.keys(settings.headers)) init.headers[name] = settings.headers[name]
      }
      if (settings.body !== undefined) init.body = settings.body
      if (settings.signal !== undefined && settings.signal !== null) init.signal = settings.signal
      let response = null
      try {
        response = await fetch(path, init)
      } catch (cause) {
        throw createError(msg('networkError'), 'network')
      }
      let payload = null
      try {
        payload = await response.json()
      } catch (cause) {
        payload = null
      }
      if (response.ok && payload !== null && payload.ok === true) return payload
      const info = readErrorPayload(payload, response.status)
      throw createError(info.message, info.code)
    }

    // ---------------------------------------------------------------------------
    // Shared store
    // ---------------------------------------------------------------------------

    function createSnapshot() {
      return {
        board: null,
        loading: false,
        uploading: false,
        mutating: false,
        error: '',
        statusText: '',
        selectedId: null,
        // Multi-select is tracked separately from the details target: a plain
        // click selects one image, Cmd/Ctrl-click grows or shrinks this set.
        selectedIds: [],
        selectionAnchorId: null,
        tagFilter: '',
        searchQuery: '',
        uploads: [],
        editorDirty: false,
        // `undefined` means "no pending selection"; `null` is a real target
        // (close the details panel) and is kept distinct on purpose.
        pendingSelectId: undefined,
      }
    }

    let snapshot = createSnapshot()
    const listeners = new Set()
    let refreshToken = 0
    let uploadKeySeq = 0
    /**
     * Host revision last applied to `snapshot.board`. `null` means "unknown"
     * (the activation read has not succeeded yet), so the next sync retries the
     * full state read.
     */
    let boardRevision = null
    /** Board timestamp last applied; paired with the revision to survive Host reloads. */
    let boardUpdatedAt = null
    /** One revision check at a time; keeps polling from stacking requests. */
    let revisionCheckBusy = false
    /** Cleanup for the foreground poll installed by `startBoardSync`. */
    let boardSyncStop = null
    /** Mounted Moodboard pages; with none, the ticker uses the idle cadence. */
    let mountedPages = 0
    /** When the last revision check started (ms), for the idle cadence. */
    let lastRevisionCheckAt = 0

    /** Count one mounted Moodboard page; returns the unmount cleanup. */
    function trackPageMount() {
      mountedPages += 1
      let released = false
      return () => {
        if (released) return
        released = true
        mountedPages = Math.max(0, mountedPages - 1)
      }
    }

    function setState(patch) {
      snapshot = { ...snapshot, ...patch }
      for (const listener of Array.from(listeners)) {
        try {
          listener()
        } catch (error) {
          // A broken subscriber must not stop the others or the action.
        }
      }
    }

    function subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }

    function getSnapshot() {
      return snapshot
    }

    /**
     * Subscribe to one derived value of the store. The selector must return a
     * primitive or an existing reference, so unrelated store changes (search
     * typing, status text, upload progress) do not re-render the subscriber.
     */
    function useStoreSelector(selector) {
      return useSyncExternalStore(subscribe, () => selector(snapshot))
    }

    /** Style elements this module added to `document.head` (removed on disposal). */
    const injectedStyleIds = new Set()

    /**
     * Put a stylesheet in `document.head` once instead of re-rendering a large
     * `<style>` child on every render. Without a document (tests) it falls back
     * to rendering the `<style>` element.
     */
    function injectStyle(id, css) {
      try {
        if (typeof document !== 'undefined' && document !== null && document.head) {
          let node = document.getElementById(id)
          if (node === null) {
            node = document.createElement('style')
            node.id = id
            document.head.appendChild(node)
          }
          if (node.textContent !== css) node.textContent = css
          injectedStyleIds.add(id)
          return null
        }
      } catch (error) {
        // Fall through to the inline element.
      }
      return h('style', null, css)
    }

    function removeInjectedStyles() {
      for (const id of injectedStyleIds) {
        try {
          const node = document.getElementById(id)
          if (node !== null && node.parentNode) node.parentNode.removeChild(node)
        } catch (error) {
          // A detached document cannot be cleaned.
        }
      }
      injectedStyleIds.clear()
    }

    function clearError() {
      setState({ error: '' })
    }

    function setStatus(text) {
      setState({ statusText: typeof text === 'string' ? text : '' })
    }

    /** Whether two normalized images render identically. */
    function sameImage(left, right) {
      if (left === undefined || right === undefined) return false
      for (const key of Object.keys(right)) {
        if (key === 'tags') continue
        if (left[key] !== right[key]) return false
      }
      if (left.tags.length !== right.tags.length) return false
      return left.tags.every((tag, index) => tag === right.tags[index])
    }

    function applyBoard(rawBoard) {
      const board = normalizeBoard(rawBoard)
      // Keep the previous object for every unchanged image so memoized cards
      // skip re-rendering after a refresh that changed one image.
      if (snapshot.board !== null) {
        const previous = new Map(snapshot.board.images.map((image) => [image.id, image]))
        board.images = board.images.map((image) => {
          const earlier = previous.get(image.id)
          return sameImage(earlier, image) ? earlier : image
        })
      }
      liveImageKeys = new Set(board.images.map(imageKey))
      for (const [key, objectUrl] of imageUrlCache) {
        if (liveImageKeys.has(key)) continue
        URL.revokeObjectURL(objectUrl)
        imageUrlCache.delete(key)
      }
      const current = snapshot.selectedId
      const stillPresent = current !== null && board.images.some((image) => image.id === current)
      const filter = snapshot.tagFilter
      const filterStillPresent = filter !== '' && board.allTags.indexOf(filter) !== -1
      const present = new Set(board.images.map((image) => image.id))
      const selectedIds = snapshot.selectedIds.filter((id) => present.has(id))
      const anchor = snapshot.selectionAnchorId
      setState({
        board,
        loading: false,
        selectedId: stillPresent ? current : null,
        selectedIds,
        selectionAnchorId: anchor !== null && present.has(anchor) ? anchor : null,
        tagFilter: filterStillPresent ? filter : '',
      })
    }

    /** The board timestamp of a raw `/api/state` payload, or `null`. */
    function boardUpdatedAtOf(rawBoard) {
      return rawBoard !== null && typeof rawBoard === 'object' && typeof rawBoard.updatedAt === 'string'
        ? rawBoard.updatedAt
        : null
    }

    /**
     * Re-read the full board. A silent refresh (the poll path) keeps the loaded
     * gallery on screen and ignores transient transport failures; explicit
     * refreshes keep the loading and error states.
     */
    async function refresh(options) {
      const silent = options !== undefined && options !== null && options.silent === true
      refreshToken += 1
      const token = refreshToken
      if (!silent) setState({ loading: true })
      try {
        const payload = await requestJson(`${API_ROOT}/state`)
        if (token !== refreshToken) return
        const recovering = snapshot.board === null
        if (Number.isSafeInteger(payload.revision)) boardRevision = payload.revision
        boardUpdatedAt = boardUpdatedAtOf(payload.board)
        applyBoard(payload.board)
        // A successful read clears the "could not load" banner left behind by an
        // earlier failed activation or retry read.
        if (recovering && snapshot.error !== '') setState({ error: '' })
      } catch (error) {
        if (token !== refreshToken) return
        if (silent) {
          // The poll can take the token from a non-silent refresh that was
          // showing the loading state, so always release that flag here. A
          // missing board still needs the load error.
          const patch = {}
          if (snapshot.loading) patch.loading = false
          if (snapshot.board === null) patch.error = msg('loadFailed', { message: messageOf(error) })
          if (Object.keys(patch).length > 0) setState(patch)
          return
        }
        setState({ loading: false, error: msg('loadFailed', { message: messageOf(error) }) })
      }
    }

    /** Host-style tag list: case-insensitive unique, first spelling kept, sorted. */
    function hostTagList(images) {
      const seen = new Map()
      for (const image of images) {
        for (const tag of image.tags) {
          const key = tag.toLowerCase()
          if (!seen.has(key)) seen.set(key, tag)
        }
      }
      return Array.from(seen.values()).sort((left, right) => left.localeCompare(right, 'en'))
    }

    /**
     * Adopt the host's commit revision when it is exactly the next one after
     * the board this client shows: then the local change *is* the server state
     * and no `/api/state` read is needed. Any other value means another write
     * landed as well.
     */
    function adoptCommit(payload) {
      const revision = payload !== null && typeof payload === 'object' ? payload.revision : undefined
      if (!Number.isSafeInteger(revision) || boardRevision === null || revision !== boardRevision + 1) return false
      boardRevision = revision
      boardUpdatedAt = typeof payload.updatedAt === 'string' ? payload.updatedAt : null
      return true
    }

    /**
     * Apply one successful mutation to the shown board without re-reading it.
     * `change` maps the current images to the new list. When the host reports
     * another write in between, reconcile with one silent full read instead.
     */
    async function applyCommit(payload, change) {
      const board = snapshot.board
      if (board === null) {
        await refresh()
        return
      }
      // A state read already in flight predates this write: let it be discarded.
      refreshToken += 1
      const images = change(board.images.slice()).filter((image) => image !== null && image !== undefined)
      const updatedAt = payload !== null && typeof payload === 'object' && typeof payload.updatedAt === 'string'
      applyBoard({
        version: board.version,
        updatedAt: updatedAt ? payload.updatedAt : board.updatedAt,
        images,
        allTags: hostTagList(images),
      })
      if (snapshot.loading) setState({ loading: false })
      if (!adoptCommit(payload)) await refresh({ silent: true })
    }

    /** Replace one image (by id) with the host's view of it. */
    function replaceImageIn(rawImage) {
      const next = normalizeImage(rawImage)
      return (images) => (next === null ? images : images.map((image) => (image.id === next.id ? next : image)))
    }

    function ensureLoaded() {
      if (snapshot.board === null && !snapshot.loading) void refresh()
    }

    /**
     * Compare the host revision with the one applied to this store and re-read
     * the board only when they differ. Returns whether a refresh was applied.
     * A not-yet-loaded board also retries the initial read, so a panel opened
     * while the Host was still starting recovers on its own.
     */
    async function pullBoardRevision() {
      if (revisionCheckBusy) return false
      revisionCheckBusy = true
      lastRevisionCheckAt = Date.now()
      try {
        if (snapshot.loading || snapshot.uploading || snapshot.mutating) return false
        if (snapshot.board === null) {
          await refresh({ silent: true })
          return snapshot.board !== null
        }
        let payload
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        const timer =
          controller !== null && typeof setTimeout === 'function'
            ? setTimeout(() => controller.abort(), REVISION_TIMEOUT_MS)
            : null
        try {
          payload = await requestJson(REVISION_PATH, controller === null ? undefined : { signal: controller.signal })
        } catch (error) {
          return false
        } finally {
          if (timer !== null) clearTimeout(timer)
        }
        // A full refresh may have started meanwhile; it owns the state read and
        // the loading flag, so wait for it instead of superseding it.
        if (snapshot.loading) return false
        const revision = payload !== null && typeof payload === 'object' ? payload.revision : undefined
        // The revision resets when the Host itself reloads, so pair it with the
        // board timestamp: a reload that reads a newer board still refreshes.
        const updatedAt = payload !== null && typeof payload === 'object' ? payload.updatedAt : undefined
        const timestampKnown = typeof updatedAt === 'string' || updatedAt === null
        const revisionChanged = Number.isSafeInteger(revision) && revision !== boardRevision
        const timestampChanged = timestampKnown && updatedAt !== boardUpdatedAt
        if (!revisionChanged && !timestampChanged) return false
        await refresh({ silent: true })
        return true
      } finally {
        revisionCheckBusy = false
      }
    }

    /**
     * Keep the board in sync with writes made outside this client session: an
     * agent adding references through the HTTP API, another window, or a
     * reconnect. Polls one cheap revision read while the document is visible and
     * checks immediately on focus, network recovery and visibility return.
     */
    function startBoardSync() {
      if (boardSyncStop !== null) return boardSyncStop
      const check = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        // With the panel closed only the composer counts depend on the board.
        if (mountedPages === 0 && Date.now() - lastRevisionCheckAt < IDLE_REVISION_POLL_MS) return
        void pullBoardRevision()
      }
      const onVisibilityChange = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        void pullBoardRevision()
      }
      const onForeground = () => {
        void pullBoardRevision()
      }
      const timer = typeof setInterval === 'function' ? setInterval(check, REVISION_POLL_MS) : null
      if (timer !== null && typeof timer === 'object' && typeof timer.unref === 'function') timer.unref()
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange)
      if (typeof window !== 'undefined') {
        window.addEventListener('focus', onForeground)
        window.addEventListener('online', onForeground)
      }
      const stop = () => {
        if (timer !== null) clearInterval(timer)
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange)
        if (typeof window !== 'undefined') {
          window.removeEventListener('focus', onForeground)
          window.removeEventListener('online', onForeground)
        }
        if (boardSyncStop === stop) boardSyncStop = null
      }
      boardSyncStop = stop
      return stop
    }

    function stopBoardSync() {
      if (boardSyncStop !== null) boardSyncStop()
    }

    function selectImage(id) {
      if (snapshot.selectedId === id) return
      if (snapshot.editorDirty && snapshot.selectedId !== null) {
        setState({ pendingSelectId: id })
        return
      }
      setState({ selectedId: id })
    }

    function confirmSelect() {
      const target = snapshot.pendingSelectId
      if (target === undefined) return
      setState({ selectedId: target, pendingSelectId: undefined, editorDirty: false })
    }

    function cancelPendingSelect() {
      setState({ pendingSelectId: undefined })
    }

    function setTagFilter(tag) {
      setState({ tagFilter: typeof tag === 'string' ? tag : '' })
    }

    /**
     * Keep the raw text (so multi-word queries can be typed) and trim it when
     * matching: a whitespace-only query counts as empty everywhere.
     */
    function setSearchQuery(value) {
      const next = typeof value === 'string' ? value : ''
      if (snapshot.searchQuery === next) return
      setState({ searchQuery: next })
    }

    function clearSearch() {
      if (snapshot.searchQuery === '') return
      setState({ searchQuery: '' })
    }

    // ---- multi-select ---------------------------------------------------------

    /** Plain click: one focused image, and the details panel follows it. */
    function selectSingleImage(id) {
      setState({ selectedIds: [id], selectionAnchorId: id })
      selectImage(id)
    }

    /** Cmd/Ctrl-click: add or remove one image without dropping the others. */
    function toggleSelectedImage(id) {
      const current = snapshot.selectedIds
      const alreadySelected = current.indexOf(id) !== -1
      const next = alreadySelected ? current.filter((entry) => entry !== id) : current.concat([id])
      setState({ selectedIds: next, selectionAnchorId: id })
      if (!alreadySelected) {
        selectImage(id)
        return
      }
      if (snapshot.selectedId !== id) return
      selectImage(next.length > 0 ? next[next.length - 1] : null)
    }

    /** Shift-click: a contiguous range over the currently visible order. */
    function selectRangeTo(id, visibleIds) {
      const list = Array.isArray(visibleIds) ? visibleIds : []
      const targetIndex = list.indexOf(id)
      const anchor = snapshot.selectionAnchorId
      const anchorIndex = anchor === null ? -1 : list.indexOf(anchor)
      if (targetIndex === -1 || anchorIndex === -1) {
        selectSingleImage(id)
        return
      }
      const start = Math.min(anchorIndex, targetIndex)
      const end = Math.max(anchorIndex, targetIndex)
      const next = list.slice(start, end + 1)
      if (next.length === 0) {
        selectSingleImage(id)
        return
      }
      setState({ selectedIds: next })
      selectImage(id)
    }

    function clearSelection() {
      if (snapshot.selectedIds.length === 0 && snapshot.selectedId === null && snapshot.selectionAnchorId === null) return
      setState({ selectedIds: [], selectionAnchorId: null })
      selectImage(null)
    }

    /** Normalize an id list for select-all/invert. */
    function uniqueIdList(ids) {
      if (!Array.isArray(ids)) return []
      const list = []
      for (const id of ids) {
        if (typeof id !== 'string' || id === '') continue
        if (!list.includes(id)) list.push(id)
      }
      return list
    }

    /** Select every currently visible image (bulk selection; details closed). */
    function selectAllImages(ids) {
      const list = uniqueIdList(ids)
      if (list.length === 0) return 0
      setState({ selectedIds: list, selectionAnchorId: list[list.length - 1] })
      selectImage(null)
      return list.length
    }

    /** Invert the selection over the currently visible images. */
    function invertSelectedImages(ids) {
      const list = uniqueIdList(ids)
      if (list.length === 0) return 0
      const current = new Set(snapshot.selectedIds)
      const next = list.filter((id) => !current.has(id))
      setState({ selectedIds: next, selectionAnchorId: next.length > 0 ? next[next.length - 1] : null })
      selectImage(null)
      return next.length
    }

    /** Close the details panel and drop the card selection with it. */
    function closeDetails() {
      if (snapshot.selectedIds.length !== 0 || snapshot.selectionAnchorId !== null) {
        setState({ selectedIds: [], selectionAnchorId: null })
      }
      selectImage(null)
    }

    function setEditorDirty(dirty) {
      const next = dirty === true
      if (snapshot.editorDirty === next) return
      setState({ editorDirty: next })
    }

    // ---- uploads --------------------------------------------------------------

    function addUpload(name) {
      uploadKeySeq += 1
      const key = `mb-upload-${uploadKeySeq}`
      const entry = { key, name, state: 'working', message: msg('uploadingFile', { name }) }
      setState({ uploads: snapshot.uploads.concat([entry]) })
      return key
    }

    function updateUpload(key, patch) {
      setState({
        uploads: snapshot.uploads.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)),
      })
    }

    function failUpload(key, message) {
      updateUpload(key, { state: 'error', message })
      setStatus(message)
    }

    function clearUploads() {
      setState({ uploads: [] })
    }

    async function uploadFiles(fileList) {
      const files = []
      try {
        const length =
          fileList !== null && fileList !== undefined && typeof fileList.length === 'number' ? fileList.length : 0
        for (let index = 0; index < length; index += 1) {
          const file = fileList[index]
          if (file !== null && file !== undefined) files.push(file)
        }
      } catch (error) {
        return
      }
      if (files.length === 0) return
      setState({ uploading: true, error: '' })
      let failed = 0
      try {
        for (const file of files) {
          const ok = await uploadOne(file)
          if (!ok) failed += 1
        }
      } finally {
        setState({
          uploading: false,
          statusText:
            failed === 0
              ? msg('uploadComplete', { count: files.length })
              : msg('uploadFinishedWithErrors', { count: failed }),
        })
      }
    }

    async function uploadOne(file) {
      const name = stringOr(file.name, '') !== '' ? file.name : 'image'
      const key = addUpload(name)
      try {
        if (typeof file.type !== 'string' || file.type.indexOf('image/') !== 0) {
          failUpload(key, msg('fileNotImage', { name }))
          return false
        }
        if (typeof file.size === 'number' && file.size > MAX_FILE_BYTES) {
          failUpload(key, msg('fileTooLarge', { name }))
          return false
        }
        if (snapshot.board !== null && snapshot.board.images.length >= MAX_IMAGES) {
          failUpload(key, msg('boardFull'))
          return false
        }
        let payload = null
        try {
          payload = await prepareUploadPayload(file)
        } catch (error) {
          failUpload(key, msg(errorCode(error) === 'encode' ? 'encodeFailed' : 'decodeFailed', { name }))
          return false
        }
        const created = await requestJson(`${API_ROOT}/images`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ data: payload.data, mediaType: payload.mediaType, name }),
        })
        updateUpload(key, { state: 'done', message: msg('uploadDone', { name }) })
        setStatus(msg('uploadDone', { name }))
        // Each file appears as soon as it is stored; no full board read per file.
        const image = normalizeImage(created.image)
        await applyCommit(created, (images) => (image === null ? images : images.concat([image])))
        return true
      } catch (error) {
        const message = msg('uploadFailed', { name, message: messageOf(error) })
        updateUpload(key, { state: 'error', message })
        setState({ error: message })
        return false
      }
    }

    async function replaceImage(image, file) {
      const name = stringOr(file.name, '') !== '' ? file.name : image.name
      const key = addUpload(name)
      updateUpload(key, { message: msg('replacing', { name }) })
      setStatus(msg('replacing', { name }))
      try {
        if (typeof file.type !== 'string' || file.type.indexOf('image/') !== 0) {
          throw createError(msg('fileNotImage', { name }), 'invalid')
        }
        if (typeof file.size === 'number' && file.size > MAX_FILE_BYTES) {
          throw createError(msg('fileTooLarge', { name }), 'invalid')
        }
        let payload = null
        try {
          payload = await prepareUploadPayload(file)
        } catch (error) {
          throw createError(msg(errorCode(error) === 'encode' ? 'encodeFailed' : 'decodeFailed', { name }), 'invalid')
        }
        const replaced = await requestJson(`${API_ROOT}/images/${encodeURIComponent(image.id)}/replace`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ data: payload.data, mediaType: payload.mediaType, name }),
        })
        updateUpload(key, { state: 'done', message: msg('replaceDone', { name }) })
        setStatus(msg('replaceDone', { name }))
        await applyCommit(replaced, replaceImageIn(replaced.image))
        return true
      } catch (error) {
        const message = msg('replaceFailed', { name, message: messageOf(error) })
        updateUpload(key, { state: 'error', message })
        setState({ error: message })
        return false
      }
    }

    // ---- mutations ------------------------------------------------------------

    async function setPinned(image, pinned) {
      setState({ mutating: true, error: '' })
      // Optimistic: the pin flips at once; a failure restores the server state.
      const board = snapshot.board
      if (board !== null) {
        refreshToken += 1
        applyBoard({
          version: board.version,
          updatedAt: board.updatedAt,
          images: board.images.map((entry) => (entry.id === image.id ? { ...entry, pinned: pinned === true } : entry)),
          allTags: board.allTags,
        })
      }
      try {
        const saved = await requestJson(`${API_ROOT}/images/${encodeURIComponent(image.id)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ pinned: pinned === true }),
        })
        setStatus(msg(pinned === true ? 'pinnedOn' : 'pinnedOff', { name: image.name }))
        await applyCommit(saved, replaceImageIn(saved.image))
        return true
      } catch (error) {
        await refresh({ silent: true })
        setState({ error: msg('pinFailed', { message: messageOf(error) }) })
        return false
      } finally {
        setState({ mutating: false })
      }
    }

    async function patchImage(id, fields) {
      setState({ mutating: true, error: '' })
      try {
        const payload = await requestJson(`${API_ROOT}/images/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(fields),
        })
        setStatus(msg('saved'))
        await applyCommit(payload, replaceImageIn(payload.image))
        const saved = payload.image === null || payload.image === undefined ? null : normalizeImage(payload.image)
        return saved
      } catch (error) {
        if (errorCode(error) === 'not-found') await refresh()
        setState({ error: msg('saveFailed', { message: messageOf(error) }) })
        return null
      } finally {
        setState({ mutating: false })
      }
    }

    async function removeImage(image) {
      setState({ mutating: true, error: '' })
      try {
        const removed = await requestJson(`${API_ROOT}/images/${encodeURIComponent(image.id)}`, { method: 'DELETE' })
        setState({
          selectedId: snapshot.selectedId === image.id ? null : snapshot.selectedId,
          statusText: msg('removed', { name: image.name }),
        })
        await applyCommit(removed, (images) => images.filter((entry) => entry.id !== image.id))
        return true
      } catch (error) {
        if (errorCode(error) === 'not-found') {
          await refresh()
          setState({ error: msg('imageGone') })
        } else {
          setState({ error: msg('removeFailed', { message: messageOf(error) }) })
        }
        return false
      } finally {
        setState({ mutating: false })
      }
    }

    /**
     * Persist the gallery order. `ids` must list every board image id in its new
     * order (not only the visible/filtered subset).
     */
    async function reorderImages(ids) {
      if (!Array.isArray(ids) || ids.length === 0) return false
      setState({ mutating: true, error: '' })
      try {
        const reordered = await requestJson(REORDER_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ids }),
        })
        setStatus(msg('reorderDone'))
        // The host stores the list position as `order`; mirror that locally.
        const position = new Map(ids.map((id, index) => [id, index]))
        await applyCommit(reordered, (images) =>
          images.map((image) => (position.has(image.id) ? { ...image, order: position.get(image.id) } : image)),
        )
        return true
      } catch (error) {
        if (errorCode(error) === 'not-found') await refresh()
        setState({ error: msg('reorderFailed', { message: messageOf(error) }) })
        return false
      } finally {
        setState({ mutating: false })
      }
    }

    /**
     * Run one bulk operation over the current multi-selection, then reload the
     * board from `GET /state`. Deleting wins on the Host side; this client sends
     * it alone, never combined with pin/tag fields.
     */
    async function bulkUpdate(patch) {
      const ids = snapshot.selectedIds.slice()
      if (ids.length === 0) return false
      const body = { ids }
      if (patch !== null && typeof patch === 'object') {
        if (patch.pinned !== undefined) body.pinned = patch.pinned === true
        if (Array.isArray(patch.addTags) && patch.addTags.length > 0) body.addTags = patch.addTags
        if (Array.isArray(patch.removeTags) && patch.removeTags.length > 0) body.removeTags = patch.removeTags
        if (patch.delete === true) body.delete = true
      }
      setState({ mutating: true, error: '' })
      try {
        const payload = await requestJson(BULK_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        const updated = Number.isFinite(payload.updated) ? payload.updated : ids.length
        const removed = Number.isFinite(payload.removed) ? payload.removed : 0
        if (body.delete === true) {
          setState({ selectedId: null, selectedIds: [], selectionAnchorId: null })
          setStatus(msg('bulkRemoved', { count: removed > 0 ? removed : ids.length }))
        } else if (body.pinned === true) {
          setStatus(msg('bulkPinned', { count: updated }))
        } else if (body.pinned === false) {
          setStatus(msg('bulkUnpinned', { count: updated }))
        } else if (Array.isArray(body.addTags)) {
          setStatus(msg('bulkTagged', { tag: body.addTags[0], count: updated }))
        } else {
          setStatus(msg('selectionCleared'))
        }
        await refresh()
        return true
      } catch (error) {
        if (errorCode(error) === 'not-found') await refresh()
        setState({ error: msg('bulkFailed', { message: messageOf(error) }) })
        return false
      } finally {
        setState({ mutating: false })
      }
    }

    /**
     * Merge `from` into `to` across the whole board. The Host returns the number
     * of images it touched; this resolves with `{ updated }` and reloads the
     * board. Errors are thrown so the dialog can show them inline.
     */
    async function mergeTags(from, to) {
      setState({ mutating: true, error: '' })
      try {
        const payload = await requestJson(TAGS_MERGE_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ from, to }),
        })
        const updated = Number.isFinite(payload.updated) ? payload.updated : 0
        await refresh()
        return { updated }
      } finally {
        setState({ mutating: false })
      }
    }

    // ---- clipboard ------------------------------------------------------------

    /**
     * Tags/notes/source copied out of one image editor and pasted into another.
     * Module-level on purpose: it survives panel remounts, is never persisted,
     * and pasting only fills the editor — the user still has to save.
     */
    let metadataClipboard = null

    async function copyText(text) {
      if (
        navigator.clipboard !== undefined &&
        navigator.clipboard !== null &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(text)
        return
      }
      throw createError(msg('copyUnsupported'), 'copy')
    }

    async function copyBrief() {
      setState({ error: '' })
      try {
        const payload = await requestJson(`${API_ROOT}/active`)
        const brief = typeof payload.brief === 'string' ? payload.brief.trim() : ''
        if (brief === '') {
          setState({ error: msg('briefEmpty') })
          return false
        }
        await copyText(brief)
        setStatus(msg('briefCopied'))
        return true
      } catch (error) {
        setState({ error: msg('copyFailed', { message: messageOf(error) }) })
        return false
      }
    }

    // ---------------------------------------------------------------------------
    // Client-side downscale + encode pipeline
    // ---------------------------------------------------------------------------

    function loadImageElement(objectUrl) {
      return new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(createError('decode-failed', 'decode'))
        image.src = objectUrl
      })
    }

    async function decodeImageFile(file) {
      if (typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(file)
          return {
            drawable: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            release: () => {
              if (typeof bitmap.close === 'function') bitmap.close()
            },
          }
        } catch (error) {
          // Some formats are not decodable through createImageBitmap; fall back.
        }
      }
      const objectUrl = URL.createObjectURL(file)
      try {
        const image = await loadImageElement(objectUrl)
        return {
          drawable: image,
          width: image.naturalWidth || image.width,
          height: image.naturalHeight || image.height,
          release: () => URL.revokeObjectURL(objectUrl),
        }
      } catch (error) {
        URL.revokeObjectURL(objectUrl)
        throw createError('decode-failed', 'decode')
      }
    }

    /** Media types the host stores as-is. */
    const PASSTHROUGH_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

    /** Base64 (no data-URL prefix) of a Blob, read off the main thread. */
    function blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        if (typeof FileReader !== 'function') {
          reject(createError('encode-failed', 'encode'))
          return
        }
        const reader = new FileReader()
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : ''
          const comma = result.indexOf(',')
          if (comma === -1 || comma === result.length - 1) reject(createError('encode-failed', 'encode'))
          else resolve(result.slice(comma + 1))
        }
        reader.onerror = () => reject(createError('encode-failed', 'encode'))
        reader.readAsDataURL(blob)
      })
    }

    /** `canvas.toBlob` as a promise; `null` when the type is not supported. */
    function canvasToBlob(canvas, type, quality) {
      return new Promise((resolve) => {
        try {
          canvas.toBlob((blob) => resolve(blob !== null && blob.type === type ? blob : null), type, quality)
        } catch (error) {
          resolve(null)
        }
      })
    }

    /**
     * Prepare one file for `POST /api/images`.
     *
     * - A PNG/JPEG/WebP/GIF that already fits `MAX_EDGE` and
     *   `PASSTHROUGH_MAX_BYTES` is uploaded as-is: no generational loss, crisp
     *   text in UI screenshots, and GIF animation is kept.
     * - Anything larger is downscaled on a canvas. PNG sources stay lossless PNG
     *   (screenshots); other sources become WebP 0.85, else JPEG 0.85.
     *
     * Encoding uses `canvas.toBlob` + `FileReader`, which do not block the main
     * thread the way `toDataURL` does.
     */
    async function prepareUploadPayload(file) {
      const source = await decodeImageFile(file)
      try {
        const longest = Math.max(source.width, source.height)
        if (!(longest > 0)) throw createError('empty-image', 'decode')
        const declaredType = typeof file.type === 'string' ? file.type.toLowerCase() : ''
        const fitsAsIs =
          PASSTHROUGH_TYPES.indexOf(declaredType) !== -1 &&
          longest <= MAX_EDGE &&
          typeof file.size === 'number' &&
          file.size > 0 &&
          file.size <= PASSTHROUGH_MAX_BYTES
        if (fitsAsIs) return { data: await blobToBase64(file), mediaType: declaredType }

        const scale = Math.min(1, MAX_EDGE / longest)
        const width = Math.max(1, Math.round(source.width * scale))
        const height = Math.max(1, Math.round(source.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        if (context === null) throw createError('no-canvas', 'encode')
        context.drawImage(source.drawable, 0, 0, width, height)

        const attempts =
          declaredType === 'image/png'
            ? [['image/png', undefined]]
            : [
                ['image/webp', ENCODE_QUALITY],
                ['image/jpeg', ENCODE_QUALITY],
              ]
        for (const [type, quality] of attempts) {
          const blob = await canvasToBlob(canvas, type, quality)
          if (blob !== null && blob.size > 0) return { data: await blobToBase64(blob), mediaType: type }
        }
        throw createError('encode-failed', 'encode')
      } finally {
        try {
          source.release()
        } catch (error) {
          // Releasing a bitmap twice is harmless.
        }
      }
    }

    // ---------------------------------------------------------------------------
    // Composer directive insertion
    // ---------------------------------------------------------------------------

    /**
     * Insert the style-guide directive into the draft.
     *
     * Idempotent on purpose: the composer trigger keeps DOM focus after a click,
     * so a following Enter re-activates it. When the draft already contains the
     * exact directive for this pinned count nothing is inserted and only the
     * existing confirmation status is raised.
     *
     * @returns {boolean} whether the click was handled (inserted or already present).
     */
    function insertReferenceDirective(actions, draft, pinnedCount, t) {
      const text = t('agentDirective', { count: pinnedCount })
      const existing = typeof draft === 'string' ? draft : ''
      if (existing.indexOf(text) !== -1) {
        setStatus(t('referenceInserted'))
        return true
      }
      try {
        if (actions !== null && actions !== undefined && typeof actions.insertText === 'function') {
          let span
          if (typeof actions.captureInsertion === 'function') span = actions.captureInsertion()
          const inserted = actions.insertText(text, span)
          if (inserted !== false) {
            setStatus(t('referenceInserted'))
            return true
          }
        }
        if (actions !== null && actions !== undefined && typeof actions.setDraft === 'function') {
          const separator = existing.trim() === '' || /\s$/.test(existing) ? '' : ' '
          actions.setDraft(existing + separator + text)
          setStatus(t('referenceInserted'))
          return true
        }
        setState({ error: t('insertFailed') })
        return false
      } catch (error) {
        setState({ error: t('insertFailed') })
        return false
      }
    }

    /**
     * Move focus out of the composer trigger and into the draft editor after the
     * directive is handled, so the next Enter sends instead of re-activating the
     * button. The editor query is read-only; caret placement is best effort. If
     * no editor exists, blurring the button still removes the re-trigger path.
     */
    function focusComposerEditor(button) {
      let editor = null
      try {
        editor = document.querySelector('[contenteditable="true"]')
      } catch (error) {
        editor = null
      }
      if (editor === null || editor === undefined) {
        if (button !== null && button !== undefined && typeof button.blur === 'function') button.blur()
        return
      }
      try {
        editor.focus()
      } catch (error) {
        // A hidden or detached editor cannot take focus; insertion already happened.
      }
      try {
        const selection = window.getSelection()
        if (selection === null || selection === undefined || typeof document.createRange !== 'function') return
        const range = document.createRange()
        range.selectNodeContents(editor)
        range.collapse(false)
        selection.removeAllRanges()
        selection.addRange(range)
      } catch (error) {
        // Caret placement is best effort; focus alone already prevents re-triggering.
      }
    }

    // ---------------------------------------------------------------------------
    // Styles (component-local; `dsh-mb-` prefix; theme tokens only)
    // ---------------------------------------------------------------------------

    const PAGE_CSS = `
.dsh-mb-page {
  /* Host theme tokens only. Surfaces follow the harness elevation ramp, borders
     use the harness border scale, type and radii come from the harness scale,
     and the accent is the harness brand — monochrome by design (near-black in
     light, near-white in dark) so that colour stays reserved for state.
     Nothing here overrides a host token. */
  --mb-font: var(--dsw-font-family);
  --mb-accent-500: var(--dsw-alias-brand-primary);
  --mb-accent-600: var(--dsw-alias-brand-primary);
  --mb-accent-700: var(--dsw-alias-button-primary-hover);
  --mb-canvas: var(--dsw-alias-bg-base);
  --mb-card: var(--dsw-alias-bg-layer-1);
  --mb-elevated: var(--dsw-alias-bg-layer-2);
  --mb-accent: var(--mb-accent-600);
  --mb-r-sm: var(--dsw-radius-md);
  --mb-r-md: var(--dsw-radius-lg);
  --mb-r-lg: var(--dsw-radius-xl);
  --mb-ease: var(--ds-ease-in-out);
  --mb-surface: var(--mb-card);
  --mb-surface-2: var(--dsw-alias-bg-layer-2);
  --mb-line: var(--dsw-alias-border-l2);
  --mb-line-strong: var(--dsw-alias-border-l4);
  --mb-warm-wash: var(--dsw-alias-bg-layer-2);
  --mb-ambient: var(--dsw-alias-interactive-bg-hover);
  --mb-ink-2: var(--dsw-alias-label-secondary);
  --mb-shadow-1: 0 1px 2px rgba(0, 0, 0, 0.06), 0 10px 24px -18px rgba(0, 0, 0, 0.28);
  --mb-shadow-2: 0 2px 6px rgba(0, 0, 0, 0.08), 0 22px 48px -26px rgba(0, 0, 0, 0.36);
  --mb-shadow-accent: 0 10px 22px -14px color-mix(in oklab, var(--mb-accent-600) 55%, transparent);

  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  min-height: 0;
  padding: 0 clamp(16px, 3vw, 34px) 20px;
  overflow: hidden;
  background: var(--mb-canvas);
  color: var(--dsw-alias-label-primary);
  font-family: var(--mb-font);
  font-size: 13.5px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
.dsh-mb-page :is(button, input, textarea, select) { font-family: inherit; }
.dsh-mb-page .dsh-mb-hint,
.dsh-mb-page .dsh-mb-hero-hint { color: var(--mb-ink-2); }
.dsh-mb-page .dsh-mb-input::placeholder,
.dsh-mb-page .dsh-mb-textarea::placeholder { color: var(--mb-ink-2); opacity: 0.85; }
.dsh-mb-page ::selection { background: color-mix(in oklab, var(--mb-accent-500) 28%, transparent); }

/* ---------------------------------------------------------------- header */

.dsh-mb-page { width: 100%; max-width: 1680px; margin: 0 auto; }
.dsh-mb-header { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; flex: none; padding-top: calc(20px + var(--dsh-frame-top-clearance, 0px)); }
.dsh-mb-head { display: flex; align-items: center; gap: 11px; min-width: 0; }
.dsh-mb-head-icon { display: grid; place-items: center; flex: none; width: 38px; height: 38px; border: 1px solid transparent; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted); box-shadow: var(--mb-shadow-1); }
.dsh-mb-head-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.dsh-mb-title { margin: 0; font-size: 21px; font-weight: 650; line-height: 1.15; letter-spacing: -0.018em; }
.dsh-mb-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dsh-mb-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dsh-mb-meta-pill { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 8px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-mb-meta-pill--amber { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, var(--mb-line)); background: var(--dsw-alias-state-warn-tertiary); color: var(--dsw-alias-label-primary); }
.dsh-mb-meta-pill--amber svg { color: var(--mb-accent); }
.dsh-mb-header-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; }

/* --------------------------------------------------------------- buttons */

.dsh-mb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border: 1px solid var(--mb-line); border-radius: var(--mb-r-sm); background: var(--dsw-alias-button-elevated-fill); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer; transition: background 0.16s var(--mb-ease), border-color 0.16s var(--mb-ease), box-shadow 0.16s var(--mb-ease), transform 0.16s var(--mb-ease); touch-action: manipulation; }
.dsh-mb-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); border-color: var(--mb-line-strong); }
.dsh-mb-btn:active:not(:disabled) { transform: translateY(1px); }
.dsh-mb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.dsh-mb-btn--primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-inverted); box-shadow: var(--mb-shadow-1); }
.dsh-mb-btn--primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); border-color: transparent; box-shadow: var(--mb-shadow-2); }
.dsh-mb-btn--danger { color: var(--dsw-alias-state-error-primary); }
.dsh-mb-btn--danger:hover:not(:disabled) { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, var(--mb-surface)); }
.dsh-mb-btn--ghost { border-color: transparent; background: transparent; }
.dsh-mb-btn--ghost:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-mb-btn--icon { width: 32px; padding: 0; }
.dsh-mb-btn--small { height: 28px; padding: 0 10px; font-size: 12px; border-radius: var(--dsw-radius-sm); }
.dsh-mb-btn--small.dsh-mb-btn--icon { width: 28px; padding: 0; }
.dsh-mb-btn-text { display: inline; }

/* ------------------------------------------------------- banners/uploads */

.dsh-mb-banner { display: flex; align-items: flex-start; gap: 10px; flex: none; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent); border-radius: var(--mb-r-sm); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--mb-surface)); }
.dsh-mb-banner-text { flex: 1; min-width: 0; margin: 0; overflow-wrap: anywhere; font-size: 12.5px; }
.dsh-mb-uploads { display: flex; flex-wrap: wrap; gap: 6px; flex: none; margin: 0; padding: 0; list-style: none; }
.dsh-mb-upload-row { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 4px 10px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--mb-surface); color: var(--dsw-alias-label-secondary); font-size: 11.5px; overflow-wrap: anywhere; }
.dsh-mb-upload-row[data-state='done'] { color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 55%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 26%, transparent); }
.dsh-mb-upload-row[data-state='error'] { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent); }
.dsh-mb-uploads-head { display: flex; align-items: center; gap: 8px; flex: none; }

/* ---------------------------------------------------------- page layout */

.dsh-mb-body { display: flex; flex: 1; gap: 18px; min-height: 0; }
.dsh-mb-main { display: flex; flex-direction: column; gap: 18px; flex: 1; min-width: 0; min-height: 0; overflow-y: auto; padding: 2px 4px 12px 0; scrollbar-gutter: stable; }
.dsh-mb-page[data-bulk='true'] .dsh-mb-main { padding-bottom: 78px; }
.dsh-mb-side { display: flex; flex-direction: column; gap: 10px; flex: 0 0 360px; min-width: 0; height: 100%; overflow: hidden; padding-left: 18px; border-left: 1px solid var(--mb-line); }
.dsh-mb-section { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dsh-mb-section-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-width: 0; }
.dsh-mb-section-title { margin: 0; font-size: 15px; font-weight: 650; line-height: 22px; letter-spacing: -0.012em; }
.dsh-mb-section-count { display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; font-variant-numeric: tabular-nums; }
.dsh-mb-section-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-left: auto; }
.dsh-mb-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; overflow-wrap: anywhere; }
.dsh-mb-reorder-hint { display: inline-flex; align-items: center; gap: 4px; opacity: 0.85; }
.dsh-mb-gallery-hint { margin-left: 2px; }
.dsh-mb-no-results { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 40px 20px; border: 1px dashed var(--mb-line-strong); border-radius: var(--mb-r-md); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); text-align: center; }

/* ---------------------------------------------------- active style guide */

.dsh-mb-hero { position: relative; display: flex; flex-direction: column; gap: 10px; flex: none; overflow: hidden; padding: 14px 16px 15px; border: 1px solid var(--mb-line); border-radius: var(--mb-r-lg); background: linear-gradient(180deg, var(--mb-warm-wash), var(--dsw-alias-bg-layer-1) 72%); color: var(--dsw-alias-label-primary); box-shadow: var(--mb-shadow-1); }
.dsh-mb-hero::after { content: ''; position: absolute; inset: auto 14px 0; height: 1px; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent), transparent); opacity: 0.5; pointer-events: none; }
.dsh-mb-hero-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-width: 0; }
.dsh-mb-hero-title { display: flex; align-items: center; gap: 8px; margin: 0; color: var(--dsw-alias-label-primary); font-size: 15px; font-weight: 650; letter-spacing: -0.012em; }
.dsh-mb-hero-icon { display: grid; place-items: center; width: 26px; height: 26px; border: 1px solid var(--mb-line); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); color: var(--mb-accent); }
.dsh-mb-hero-badge { display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 9px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-mb-hero-badge svg { color: var(--mb-accent); }
.dsh-mb-hero-hint { margin: 0 0 0 auto; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dsh-mb-hero-empty { display: flex; align-items: center; gap: 9px; margin: 0; padding: 12px 14px; border: 1px dashed var(--mb-line-strong); border-radius: var(--dsw-radius-md); color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.dsh-mb-hero-empty svg { color: var(--mb-accent); }
.dsh-mb-active { display: flex; gap: 10px; overflow-x: auto; margin: 0; padding: 2px 2px 6px; scroll-snap-type: x proximity; scrollbar-width: thin; }
.dsh-mb-active-item { display: flex; flex-direction: column; gap: 6px; flex: 0 0 144px; min-width: 0; scroll-snap-align: start; }
.dsh-mb-active-thumb { position: relative; display: block; width: 100%; aspect-ratio: 16 / 10; padding: 0; overflow: hidden; border: 1px solid var(--mb-line); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); cursor: zoom-in; scroll-margin-top: 12px; }
.dsh-mb-active-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform 0.35s var(--mb-ease); }
.dsh-mb-active-thumb:hover img { transform: scale(1.045); }
.dsh-mb-active-meta { display: flex; align-items: center; gap: 4px; min-width: 0; }
.dsh-mb-active-name { flex: 1; min-width: 0; overflow: hidden; color: var(--dsw-alias-label-primary); font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
.dsh-mb-active-unpin { flex: none; width: 24px; height: 24px; border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary); }
.dsh-mb-active-unpin:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }

/* --------------------------------------------------------------- toolbar */

.dsh-mb-toolbar { position: sticky; top: 0; z-index: 6; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 -6px; padding: 8px 6px 9px; border-bottom: 1px solid var(--mb-line); background: color-mix(in srgb, var(--dsw-alias-bg-base) 88%, transparent); backdrop-filter: blur(14px) saturate(1.15); -webkit-backdrop-filter: blur(14px) saturate(1.15); }
.dsh-mb-search { position: relative; display: flex; align-items: center; flex: 1 1 220px; max-width: 320px; min-width: 150px; color: var(--dsw-alias-label-secondary); }
.dsh-mb-search-icon { position: absolute; left: 10px; display: flex; pointer-events: none; opacity: 0.72; }
.dsh-mb-search-input { height: 34px; padding: 0 30px 0 32px; border-radius: var(--mb-r-sm); font-size: 13px; }
.dsh-mb-search-input::-webkit-search-cancel-button, .dsh-mb-search-input::-webkit-search-decoration { -webkit-appearance: none; appearance: none; }
.dsh-mb-search-clear { position: absolute; right: 5px; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dsh-mb-search-clear:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsh-mb-filters { display: flex; align-items: center; gap: 6px; flex: 1 1 auto; min-width: 0; padding: 2px 0; overflow-x: auto; scrollbar-width: none; mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 26px), transparent); -webkit-mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 26px), transparent); }
.dsh-mb-filters::-webkit-scrollbar { display: none; }
.dsh-mb-chip { display: inline-flex; align-items: center; gap: 6px; flex: none; height: 30px; padding: 0 11px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--mb-surface); color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer; transition: background 0.16s var(--mb-ease), border-color 0.16s var(--mb-ease), color 0.16s var(--mb-ease), box-shadow 0.16s var(--mb-ease); }
.dsh-mb-chip:hover { border-color: var(--mb-line-strong); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsh-mb-chip[aria-pressed='true'] { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 0 color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.dsh-mb-chip-count { color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 500; font-variant-numeric: tabular-nums; opacity: 0.78; }
.dsh-mb-chip--action { border-style: dashed; }

/* ------------------------------------------------------------------ grid */

.dsh-mb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 14px; margin: 0; padding: 0; list-style: none; }
.dsh-mb-card { position: relative; display: flex; flex-direction: column; min-width: 0; overflow: hidden; border: 1px solid var(--mb-line); border-radius: var(--mb-r-md); background: var(--mb-surface); box-shadow: var(--mb-shadow-1); transition: transform 0.2s var(--mb-ease), box-shadow 0.2s var(--mb-ease), border-color 0.2s var(--mb-ease); }
.dsh-mb-card:hover { transform: translateY(-2px); border-color: var(--mb-line-strong); box-shadow: var(--mb-shadow-2); }
.dsh-mb-card:focus-within { border-color: var(--dsw-alias-brand-primary); }
.dsh-mb-card[data-selected='true'] { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, transparent), var(--mb-shadow-2); }
.dsh-mb-card[draggable='true'] { cursor: grab; }
.dsh-mb-card[draggable='true']:active { cursor: grabbing; }
.dsh-mb-card[data-dragging='true'] { opacity: 0.5; transform: scale(0.98); }
.dsh-mb-card[data-drop='before'] { box-shadow: inset 3px 0 0 var(--dsw-alias-brand-primary), var(--mb-shadow-2); }
.dsh-mb-card[data-drop='after'] { box-shadow: inset -3px 0 0 var(--dsw-alias-brand-primary), var(--mb-shadow-2); }
.dsh-mb-thumb-btn { position: relative; display: block; width: 100%; padding: 0; overflow: hidden; border: 0; background: var(--mb-surface-2); aspect-ratio: 4 / 3; cursor: zoom-in; }
.dsh-mb-thumb-btn img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform 0.4s var(--mb-ease); }
.dsh-mb-card:hover .dsh-mb-thumb-btn img { transform: scale(1.045); }
.dsh-mb-thumb-btn:focus-visible { outline-offset: -3px; }
.dsh-mb-thumb-frame { display: block; position: relative; width: 100%; height: 100%; }
.dsh-mb-thumb-placeholder { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.dsh-mb-pin-badge { position: absolute; top: 8px; left: 8px; z-index: 3; display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 8px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--dsw-alias-button-floating-fill); color: var(--dsw-alias-label-primary); font-size: 10px; font-weight: 500; line-height: 1; box-shadow: var(--mb-shadow-1); pointer-events: none; }
.dsh-mb-pin-badge svg { color: var(--mb-accent); }
.dsh-mb-card-actions { position: absolute; top: 8px; right: 8px; z-index: 4; display: flex; align-items: center; gap: 2px; padding: 3px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--dsw-alias-button-floating-fill); box-shadow: var(--mb-shadow-1); opacity: 0; transform: translateY(-4px); transition: opacity 0.16s var(--mb-ease), transform 0.16s var(--mb-ease); }
.dsh-mb-card:hover .dsh-mb-card-actions, .dsh-mb-card:focus-within .dsh-mb-card-actions { opacity: 1; transform: none; }
.dsh-mb-card-actions .dsh-mb-btn { width: 26px; height: 26px; padding: 0; border-color: transparent; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-primary); }
.dsh-mb-card-actions .dsh-mb-btn:hover:not(:disabled) { border-color: transparent; background: var(--dsw-alias-button-floating-hover); }
.dsh-mb-card-actions .dsh-mb-btn--danger { color: var(--dsw-alias-state-error-primary); }
.dsh-mb-card-actions .dsh-mb-btn--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
.dsh-mb-card-meta { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 9px 11px 10px; border-top: 1px solid var(--mb-line); }
.dsh-mb-card-name-row { display: flex; align-items: center; gap: 5px; min-width: 0; }
.dsh-mb-card-check { display: grid; place-items: center; flex: none; width: 15px; height: 15px; border-radius: 50%; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted); }
.dsh-mb-card-name { flex: 1; min-width: 0; overflow: hidden; font-size: 12.5px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.dsh-mb-tags { display: flex; flex-wrap: nowrap; gap: 4px; min-width: 0; min-height: 20px; overflow: hidden; }
.dsh-mb-tag { flex: none; padding: 2px 7px; border: 1px solid transparent; border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.4; white-space: nowrap; }
.dsh-mb-confirm { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px; border-top: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 22%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--mb-surface)); }
.dsh-mb-confirm .dsh-mb-hint { flex: 1 1 100%; }
.dsh-mb-load-more { display: flex; justify-content: center; padding: 8px 0 2px; }
.dsh-mb-drop-end { margin-top: 12px; padding: 14px; border: 1px dashed var(--dsw-alias-brand-primary); border-radius: var(--mb-r-md); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-size: 12px; text-align: center; }

/* ----------------------------------------------------------------- empty */

.dsh-mb-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; width: 100%; max-width: 620px; min-height: 340px; margin: auto; padding: 48px 28px 44px; border: 1px dashed var(--mb-line-strong); border-radius: var(--mb-r-lg); background: radial-gradient(110% 130% at 50% -10%, var(--mb-warm-wash), transparent 62%), var(--dsw-alias-bg-layer-1); text-align: center; }
.dsh-mb-empty-icon { display: grid; place-items: center; width: 64px; height: 64px; border: 1px solid transparent; border-radius: var(--dsw-radius-xl); background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted); box-shadow: var(--mb-shadow-1); }
.dsh-mb-empty-title { margin: 4px 0 0; font-size: 18px; font-weight: 650; letter-spacing: -0.014em; }
.dsh-mb-empty-body { margin: 0; max-width: 430px; color: var(--dsw-alias-label-secondary); font-size: 13px; overflow-wrap: anywhere; }
.dsh-mb-empty-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 6px; }
.dsh-mb-empty-hint { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; opacity: 0.85; }
.dsh-mb-empty--inline { min-height: 0; margin: 0; padding: 36px 20px; }

/* --------------------------------------------------------------- loading */

.dsh-mb-skeleton-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 14px; }
.dsh-mb-skeleton { height: 196px; border: 1px solid var(--mb-line); border-radius: var(--mb-r-md); background: linear-gradient(100deg, color-mix(in srgb, var(--dsw-alias-label-primary) 4%, var(--dsw-alias-bg-base)) 22%, color-mix(in srgb, var(--dsw-alias-label-primary) 8%, var(--dsw-alias-bg-base)) 42%, color-mix(in srgb, var(--dsw-alias-label-primary) 4%, var(--dsw-alias-bg-base)) 62%); background-size: 220% 100%; animation: dsh-mb-shimmer 1.5s linear infinite; }
.dsh-mb-skeleton--tall { height: 260px; }
@keyframes dsh-mb-shimmer { from { background-position: 120% 0; } to { background-position: -120% 0; } }

/* -------------------------------------------------------------- inspector */

.dsh-mb-details { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; border: 1px solid var(--mb-line); border-radius: var(--mb-r-lg); background: var(--mb-surface); box-shadow: var(--mb-shadow-1); }
.dsh-mb-details-head { display: flex; align-items: center; gap: 8px; flex: none; padding: 11px 14px; border-bottom: 1px solid var(--mb-line); background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--mb-surface)); }
.dsh-mb-details-heading { display: flex; flex-direction: column; gap: 1px; flex: 1; min-width: 0; }
.dsh-mb-details-kicker { color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.dsh-mb-details-title { flex: 1; min-width: 0; margin: 0; overflow: hidden; font-size: 13.5px; font-weight: 600; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.dsh-mb-details-body { display: flex; flex-direction: column; gap: 16px; flex: 1 1 auto; min-height: 0; padding: 14px; overflow-y: auto; }
.dsh-mb-details-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; flex: none; padding: 10px 14px; border-top: 1px solid var(--mb-line); background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--mb-surface)); }
.dsh-mb-details-foot .dsh-mb-btn--primary { margin-left: auto; }
.dsh-mb-details-section { display: flex; flex-direction: column; gap: 8px; }
.dsh-mb-details-section + .dsh-mb-details-section { padding-top: 14px; border-top: 1px solid var(--mb-line); }
.dsh-mb-details-manage { display: flex; flex-direction: column; gap: 8px; padding-top: 14px; border-top: 1px solid var(--mb-line); }
.dsh-mb-details-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dsh-mb-details-actions .dsh-mb-btn { height: 30px; }
.dsh-mb-preview { overflow: hidden; flex: none; border: 1px solid var(--mb-line); border-radius: var(--mb-r-sm); background: var(--dsw-alias-bg-layer-2); }
.dsh-mb-preview img { display: block; width: 100%; max-height: 220px; object-fit: contain; }
.dsh-mb-preview .dsh-mb-thumb-placeholder { height: 150px; }
.dsh-mb-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dsh-mb-label { color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 500; }
.dsh-mb-input, .dsh-mb-textarea { box-sizing: border-box; width: 100%; height: 34px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 52%, transparent); border-radius: var(--mb-r-sm); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; transition: border-color 0.15s var(--mb-ease), box-shadow 0.15s var(--mb-ease), background 0.15s var(--mb-ease); }
.dsh-mb-input:hover, .dsh-mb-textarea:hover { border-color: var(--mb-line-strong); }
.dsh-mb-input:focus, .dsh-mb-textarea:focus { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); background: var(--mb-surface); }
.dsh-mb-textarea { min-height: 92px; height: auto; padding: 9px 10px; resize: vertical; line-height: 1.55; }
.dsh-mb-input::placeholder, .dsh-mb-textarea::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.82; }
.dsh-mb-tag-editor { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dsh-mb-tag-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 4px 3px 9px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 11.5px; }
.dsh-mb-tag-remove { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: inherit; cursor: pointer; }
.dsh-mb-tag-remove:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-mb-tag-add { display: flex; align-items: center; gap: 6px; margin-top: 2px; }
.dsh-mb-tag-add .dsh-mb-input { flex: 1; }
.dsh-mb-switch { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 11px; border: 1px solid var(--mb-line); border-radius: var(--mb-r-sm); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; transition: border-color 0.15s var(--mb-ease), background 0.15s var(--mb-ease); }
.dsh-mb-switch:hover { border-color: var(--mb-line-strong); background: var(--dsw-alias-interactive-bg-hover); }
.dsh-mb-switch-track { position: relative; flex: none; width: 36px; height: 21px; border: 1px solid var(--mb-line-strong); border-radius: 999px; background: var(--mb-surface-2); transition: background 0.18s var(--mb-ease), border-color 0.18s var(--mb-ease); }
.dsh-mb-switch-knob { position: absolute; top: 2px; left: 2px; width: 15px; height: 15px; border-radius: 50%; background: var(--dsw-alias-label-secondary); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.24); transition: transform 0.18s var(--mb-ease), background 0.18s var(--mb-ease); }
.dsh-mb-switch[aria-checked='true'] { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-interactive-bg-hover); }
.dsh-mb-switch[aria-checked='true'] .dsh-mb-switch-track { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-primary); }
.dsh-mb-switch[aria-checked='true'] .dsh-mb-switch-knob { transform: translateX(15px); background: var(--dsw-alias-label-primary-inverted); }
.dsh-mb-switch-text { flex: 1; min-width: 0; }
.dsh-mb-dirty { color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 52%, var(--dsw-alias-label-primary)); font-size: 11.5px; }
.dsh-mb-saved { display: inline-flex; align-items: center; gap: 4px; color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 55%, var(--dsw-alias-label-primary)); font-size: 11.5px; }
.dsh-mb-pending { display: flex; flex-direction: column; gap: 8px; flex: none; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, transparent); border-radius: var(--mb-r-sm); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, var(--mb-surface)); font-size: 12px; }
.dsh-mb-pending-actions { display: flex; justify-content: flex-end; gap: 6px; }
.dsh-mb-link { color: var(--dsw-alias-link); font-weight: 500; overflow-wrap: anywhere; text-decoration: underline; text-decoration-color: color-mix(in srgb, currentColor 42%, transparent); text-underline-offset: 2px; }
.dsh-mb-link:hover { text-decoration-color: currentColor; }
.dsh-mb-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.dsh-mb-page :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: var(--dsw-radius-xs); }
.dsh-mb-page .dsh-mb-thumb-btn:focus-visible { outline-offset: -3px; border-radius: 0; }
.dsh-mb-page .dsh-mb-card:focus-within { outline: none; }



/* ------------------------------------------------------------------ bulk */

.dsh-mb-bulk { position: fixed; left: 50%; bottom: 22px; z-index: 55; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; max-width: min(880px, calc(100vw - 32px)); padding: 8px 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-toast-label) 12%, transparent); border-radius: 999px; background: var(--dsw-alias-toast-bg); color: var(--dsw-alias-toast-label); box-shadow: 0 22px 60px -20px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.18); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); transform: translateX(-50%); animation: dsh-mb-rise 0.2s var(--mb-ease); }
@keyframes dsh-mb-rise { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
.dsh-mb-page:has(.dsh-mb-side) .dsh-mb-bulk { left: calc(50% - 180px); }
.dsh-mb-bulk-count { display: inline-flex; align-items: center; height: 28px; padding: 0 11px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-toast-label) 16%, transparent); color: var(--dsw-alias-toast-label); font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-mb-bulk-btn { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; padding: 0; border: 1px solid transparent; border-radius: 50%; background: transparent; color: var(--dsw-alias-toast-label); cursor: pointer; transition: background 0.15s var(--mb-ease), border-color 0.15s var(--mb-ease); }
.dsh-mb-bulk-btn:hover:not(:disabled) { border-color: color-mix(in srgb, var(--dsw-alias-toast-label) 18%, transparent); background: color-mix(in srgb, var(--dsw-alias-toast-label) 14%, transparent); }
.dsh-mb-bulk-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.dsh-mb-bulk-btn--danger { color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-toast-label)); }
.dsh-mb-bulk-btn--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.dsh-mb-bulk-tag { display: flex; align-items: center; gap: 4px; }
.dsh-mb-bulk-tag .dsh-mb-input { width: 168px; height: 30px; border-color: color-mix(in srgb, var(--dsw-alias-toast-label) 18%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-toast-label) 10%, transparent); color: var(--dsw-alias-toast-label); font-size: 12px; }
.dsh-mb-bulk-tag .dsh-mb-input::placeholder { color: color-mix(in srgb, var(--dsw-alias-toast-label) 55%, transparent); }
.dsh-mb-bulk-tag .dsh-mb-btn { height: 30px; border-color: color-mix(in srgb, var(--dsw-alias-toast-label) 18%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-toast-label) 10%, transparent); color: var(--dsw-alias-toast-label); }
.dsh-mb-bulk-tag .dsh-mb-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-toast-label) 18%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-toast-label) 28%, transparent); }
.dsh-mb-bulk-hint { flex: 1 1 100%; order: 99; margin: 0; color: color-mix(in srgb, var(--dsw-alias-toast-label) 68%, transparent); font-size: 10.5px; text-align: center; }
.dsh-mb-bulk-error { flex: 1 1 100%; order: 98; margin: 0; color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-toast-label)); font-size: 11px; text-align: center; overflow-wrap: anywhere; }

/* --------------------------------------------------------------- overlays */

.dsh-mb-drop-overlay { position: absolute; inset: 12px; z-index: 80; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; border: 2px dashed color-mix(in srgb, var(--dsw-alias-toast-label) 45%, transparent); border-radius: var(--dsw-radius-xl); background: color-mix(in srgb, var(--dsw-alias-toast-bg) 88%, transparent); color: var(--dsw-alias-toast-label); font-size: 15px; font-weight: 600; text-align: center; backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); pointer-events: none; }
.dsh-mb-drop-overlay-icon { display: grid; place-items: center; width: 58px; height: 58px; border-radius: var(--dsw-radius-xl); background: color-mix(in srgb, var(--dsw-alias-toast-label) 14%, transparent); color: var(--dsw-alias-toast-label); }

/* --------------------------------------------------------------- lightbox */

.dsh-mb-lightbox { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; padding: 24px; background: color-mix(in srgb, #000 62%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); animation: dsh-mb-fade 0.16s var(--mb-ease); }
@keyframes dsh-mb-fade { from { opacity: 0; } to { opacity: 1; } }
.dsh-mb-lightbox-dialog { position: relative; display: flex; flex-direction: column; width: min(960px, 100%); max-height: 100%; min-height: 0; overflow: hidden; border: 1px solid var(--mb-line); border-radius: var(--dsw-radius-xl); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-shadow: 0 44px 120px -32px rgba(0, 0, 0, 0.62); }
.dsh-mb-lightbox-head { display: flex; align-items: center; gap: 8px; flex: none; padding: 12px 16px; border-bottom: 1px solid var(--mb-line); }
.dsh-mb-lightbox-title { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; margin: 0; overflow: hidden; font-size: 14px; font-weight: 600; line-height: 22px; white-space: nowrap; }
.dsh-mb-lightbox-title > span:first-child + * { overflow: hidden; text-overflow: ellipsis; }
.dsh-mb-lightbox-counter { flex: none; padding: 2px 8px; border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; font-variant-numeric: tabular-nums; }
.dsh-mb-lightbox-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.dsh-mb-lightbox-figure { position: relative; display: flex; flex: 1 1 auto; align-items: center; justify-content: center; min-height: 0; padding: 16px 58px; background: var(--dsw-alias-bg-layer-2); }
.dsh-mb-lightbox-image { display: block; max-width: 100%; max-height: min(58vh, 600px); object-fit: contain; border-radius: var(--dsw-radius-sm); background: #000; box-shadow: var(--mb-shadow-2); }
.dsh-mb-lightbox-figure .dsh-mb-thumb-placeholder { height: 200px; border-radius: var(--dsw-radius-md); }
.dsh-mb-lightbox-nav { position: absolute; top: 50%; transform: translateY(-50%); width: 38px; height: 38px; border: 1px solid var(--mb-line); border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-bg-base) 82%, transparent); color: var(--dsw-alias-label-primary); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); box-shadow: var(--mb-shadow-1); }
.dsh-mb-lightbox-nav:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); border-color: var(--mb-line-strong); }
.dsh-mb-lightbox-prev { left: 10px; }
.dsh-mb-lightbox-next { right: 10px; }
.dsh-mb-lightbox-body { display: flex; flex-direction: column; gap: 10px; flex: none; max-height: 34%; padding: 12px 16px 14px; overflow-y: auto; border-top: 1px solid var(--mb-line); }
.dsh-mb-lightbox-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dsh-mb-lightbox-notes { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; font-size: 12.5px; }
.dsh-mb-lightbox-hint { flex: none; padding: 7px 16px 9px; border-top: 1px solid var(--mb-line); color: var(--dsw-alias-label-secondary); font-size: 11px; text-align: center; }

/* ------------------------------------------------------------ dialogs */

.dsh-mb-merge-overlay { position: fixed; inset: 0; z-index: 95; display: flex; align-items: center; justify-content: center; padding: 24px; background: color-mix(in srgb, #000 55%, transparent); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); animation: dsh-mb-fade 0.16s var(--mb-ease); }
.dsh-mb-merge-dialog { display: flex; flex-direction: column; width: min(480px, 100%); max-height: min(82vh, 620px); min-height: 0; overflow: hidden; border: 1px solid var(--mb-line); border-radius: var(--dsw-radius-xl); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-shadow: 0 40px 110px -30px rgba(0, 0, 0, 0.6); }
.dsh-mb-merge-head { display: flex; align-items: center; gap: 8px; flex: none; padding: 14px 16px; border-bottom: 1px solid var(--mb-line); }
.dsh-mb-merge-title { flex: 1; min-width: 0; margin: 0; font-size: 15px; font-weight: 650; line-height: 22px; letter-spacing: -0.01em; }
.dsh-mb-merge-body { display: flex; flex-direction: column; gap: 12px; flex: 1 1 auto; min-height: 0; padding: 16px; overflow-y: auto; }
.dsh-mb-merge-list { display: flex; flex-wrap: wrap; gap: 6px; max-height: 220px; overflow-y: auto; padding: 2px; }
.dsh-mb-merge-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; }
.dsh-mb-merge-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; overflow-wrap: anywhere; }
.dsh-mb-shortcut-list { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
.dsh-mb-shortcut-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 7px 2px; border-bottom: 1px solid var(--mb-line); font-size: 12.5px; }
.dsh-mb-shortcut-row:last-child { border-bottom: 0; }
.dsh-mb-shortcut-key { flex: none; padding: 3px 8px; border: 1px solid var(--mb-line); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-family: var(--ds-font-family-code); font-size: 11px; white-space: nowrap; }

/* --------------------------------------------------------- import dialog */

.dsh-mb-import-dialog { width: min(580px, 100%); }
.dsh-mb-import-modes { display: flex; gap: 4px; padding: 4px; border: 1px solid var(--mb-line); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); }
.dsh-mb-import-mode { flex: 1 1 0; height: 30px; padding: 0 12px; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background 0.15s var(--mb-ease), color 0.15s var(--mb-ease), border-color 0.15s var(--mb-ease); }
.dsh-mb-import-mode:hover:not([aria-pressed='true']) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsh-mb-import-mode[aria-pressed='true'] { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-shadow: var(--mb-shadow-1); }
.dsh-mb-import-panel { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dsh-mb-import-row { display: flex; flex-wrap: wrap; gap: 10px; }
.dsh-mb-import-row > .dsh-mb-field { flex: 1 1 140px; }
.dsh-mb-import-row > .dsh-mb-import-limit { flex: 0 0 132px; }
.dsh-mb-import-hint { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px dashed var(--mb-line-strong); border-radius: var(--mb-r-sm); background: var(--mb-warm-wash); }
.dsh-mb-import-summary { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid var(--mb-line); border-radius: var(--mb-r-sm); background: var(--dsw-alias-bg-layer-2); }
.dsh-mb-import-counts { display: flex; flex-wrap: wrap; gap: 6px; }
.dsh-mb-import-count--added { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, var(--mb-surface)); color: var(--dsw-alias-label-primary); }
.dsh-mb-import-count--duplicates { border-color: var(--mb-line); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }
.dsh-mb-import-count--failed { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, var(--mb-surface)); color: var(--dsw-alias-label-primary); }
.dsh-mb-import-failures { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dsh-mb-import-failure { overflow-wrap: anywhere; }
.dsh-mb-import-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }

/* ================================================================== warm */

/* Host-token refinements. Rules here restate the base components with the
   tokens above; they sit before the responsive queries so mobile overrides
   still win. */

.dsh-mb-page {
  --mb-accent-ink: var(--dsw-alias-label-primary);
  --mb-accent-soft: var(--dsw-alias-button-ghost-active-fill);
}

/* ---------------------------------------------------------------- header */

.dsh-mb-head { gap: 13px; }
.dsh-mb-head-icon {
  width: 44px; height: 44px; border-radius: var(--dsw-radius-lg); border-color: transparent;
  background: linear-gradient(150deg, var(--mb-accent-500), var(--mb-accent-600) 66%);
  color: var(--dsw-alias-label-primary-inverted);
  box-shadow: var(--mb-shadow-accent), inset 0 1px 0 rgba(255, 255, 255, 0.24);
}
.dsh-mb-head-text { gap: 5px; }
.dsh-mb-title { font-size: 26px; font-weight: 700; letter-spacing: -0.024em; }
.dsh-mb-meta { gap: 7px; }
.dsh-mb-meta-pill {
  height: 24px; padding: 0 10px; border-color: var(--mb-line);
  background: var(--mb-card); font-size: 11.5px; font-weight: 600; letter-spacing: 0.005em;
}
.dsh-mb-meta-pill--amber {
  border-color: color-mix(in oklab, var(--mb-accent-500) 30%, var(--mb-line));
  background: var(--mb-accent-soft);
}
.dsh-mb-meta-pill--amber svg { color: var(--mb-accent-500); }

/* --------------------------------------------------------------- buttons */

.dsh-mb-btn {
  height: 38px; padding: 0 16px; gap: 7px; border-radius: 999px;
  border-color: var(--mb-line); background: var(--mb-card);
  font-size: 13px; font-weight: 600; letter-spacing: -0.004em;
}
.dsh-mb-btn:hover:not(:disabled) {
  border-color: color-mix(in oklab, var(--dsw-alias-label-primary) 17%, var(--mb-canvas));
  background: var(--mb-ambient);
}
.dsh-mb-btn--primary {
  border-color: transparent; background: var(--mb-accent-600); color: var(--dsw-alias-label-primary-inverted);
  box-shadow: var(--mb-shadow-accent);
}
.dsh-mb-btn--primary:hover:not(:disabled) {
  border-color: transparent; background: var(--mb-accent-700);
  box-shadow: 0 12px 26px -12px color-mix(in oklab, var(--mb-accent-700) 62%, transparent);
}
.dsh-mb-btn--ghost { border-color: transparent; background: transparent; }
.dsh-mb-btn--ghost:hover:not(:disabled) { border-color: transparent; background: var(--mb-ambient); }
.dsh-mb-btn--icon { width: 36px; padding: 0; }
.dsh-mb-btn--icon.dsh-mb-btn--small { width: 30px; }
.dsh-mb-btn--small { height: 30px; padding: 0 12px; font-size: 12px; }
.dsh-mb-btn--danger { color: var(--dsw-alias-state-error-primary); }
.dsh-mb-btn--danger:hover:not(:disabled) {
  border-color: color-mix(in oklab, var(--dsw-alias-state-error-primary) 34%, transparent);
  background: color-mix(in oklab, var(--mb-canvas) 88%, var(--dsw-alias-state-error-primary) 12%);
}
.dsh-mb-btn--primary:disabled {
  opacity: 1; border: 1px solid var(--mb-line); background: var(--mb-surface-2);
  color: var(--dsw-alias-label-secondary); box-shadow: none;
}

/* ---------------------------------------------------------- banners/uploads */

.dsh-mb-banner {
  border-color: color-mix(in oklab, var(--dsw-alias-state-error-primary) 30%, transparent);
  background: color-mix(in oklab, var(--mb-canvas) 90%, var(--dsw-alias-state-error-primary) 10%);
  border-radius: var(--dsw-radius-md);
}

/* ------------------------------------------------------- style guide hero */

.dsh-mb-hero {
  padding: 16px 18px 17px; border-radius: var(--dsw-radius-xl); border-color: var(--mb-line);
  background: linear-gradient(180deg, var(--mb-accent-soft), var(--mb-card) 62%);
  box-shadow: var(--mb-shadow-1);
}
.dsh-mb-hero::after {
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--mb-accent-500) 44%, transparent), transparent);
  opacity: 0.8;
}
.dsh-mb-hero-title { font-size: 16px; font-weight: 650; letter-spacing: -0.014em; }
.dsh-mb-hero-icon {
  width: 30px; height: 30px; border-radius: var(--dsw-radius-sm); border-color: transparent;
  background: var(--mb-accent-600); color: var(--dsw-alias-label-primary-inverted);
}
.dsh-mb-hero-badge { height: 24px; background: var(--mb-card); border-color: var(--mb-line); }
.dsh-mb-hero-badge svg { color: var(--mb-accent-500); }
.dsh-mb-hero-hint { font-size: 12.5px; }
.dsh-mb-hero-empty { border-radius: var(--dsw-radius-md); border-color: var(--mb-line-strong); background: color-mix(in oklab, var(--mb-card) 82%, transparent); }
.dsh-mb-hero-empty svg { color: var(--mb-accent-500); }
.dsh-mb-active { padding: 2px 2px 8px; gap: 12px; }
.dsh-mb-active-item { flex-basis: 156px; }
.dsh-mb-active-thumb { border-radius: var(--dsw-radius-md); border-color: var(--mb-line); background: var(--mb-surface-2); }
.dsh-mb-active-name { font-size: 12px; font-weight: 500; }

/* --------------------------------------------------------------- toolbar */

.dsh-mb-toolbar {
  padding: 10px 6px 11px; border-bottom-color: var(--mb-line);
  background: color-mix(in oklab, var(--mb-canvas) 86%, transparent);
}
.dsh-mb-search { flex: 0 1 300px; max-width: 360px; min-width: 180px; }
.dsh-mb-filters { flex: 1 1 0; }
.dsh-mb-search-input {
  height: 38px; padding: 0 32px 0 34px; border-radius: 999px;
  border-color: var(--mb-line); background: var(--mb-card); font-size: 13px;
}
.dsh-mb-search-icon { left: 12px; opacity: 0.62; }
.dsh-mb-chip {
  height: 32px; padding: 0 13px; border-radius: 999px; border-color: var(--mb-line);
  background: var(--mb-card); font-size: 12px; font-weight: 600;
}
.dsh-mb-chip:hover { border-color: var(--mb-line-strong); background: var(--mb-ambient); }
.dsh-mb-chip[aria-pressed='true'] {
  border-color: transparent; background: var(--mb-accent-600); color: var(--dsw-alias-label-primary-inverted);
  box-shadow: 0 6px 14px -8px color-mix(in oklab, var(--mb-accent-600) 68%, transparent);
}
.dsh-mb-chip[aria-pressed='true'] .dsh-mb-chip-count { color: color-mix(in oklab, var(--dsw-alias-label-primary-inverted) 84%, transparent); opacity: 1; }
.dsh-mb-chip--action { border-style: dashed; background: transparent; }

/* ------------------------------------------------------------------ grid */

.dsh-mb-grid { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
.dsh-mb-card { border-radius: var(--dsw-radius-lg); border-color: var(--mb-line); box-shadow: var(--mb-shadow-1); }
.dsh-mb-card:hover {
  transform: translateY(-3px);
  border-color: color-mix(in oklab, var(--dsw-alias-label-primary) 17%, var(--mb-canvas));
  box-shadow: var(--mb-shadow-2);
}
.dsh-mb-card[data-selected='true'] {
  border-color: var(--mb-accent-500);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--mb-accent-500) 22%, transparent), var(--mb-shadow-2);
}
.dsh-mb-card-meta { padding: 11px 13px 12px; gap: 7px; }
.dsh-mb-card-name { font-size: 13px; font-weight: 600; letter-spacing: -0.006em; }
.dsh-mb-card-check { background: var(--mb-accent-600); }
.dsh-mb-tag {
  padding: 3px 8px; background: var(--mb-accent-soft);
  color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 500;
}
.dsh-mb-pin-badge {
  border-color: var(--mb-line-strong);
  background: var(--dsw-alias-bg-multi-select);
  color: var(--dsw-alias-label-primary); font-weight: 600;
}
.dsh-mb-pin-badge svg { color: var(--dsw-alias-label-primary); }
.dsh-mb-card-actions {
  border-radius: 999px; border-color: var(--mb-line);
  background: color-mix(in oklab, var(--mb-card) 90%, transparent);
}
.dsh-mb-confirm { background: color-mix(in oklab, var(--mb-canvas) 90%, var(--dsw-alias-state-error-primary) 10%); }
.dsh-mb-drop-end { border-color: var(--mb-accent-500); background: var(--mb-accent-soft); border-radius: var(--dsw-radius-lg); }

/* ----------------------------------------------------------------- empty */

.dsh-mb-empty {
  border-radius: var(--dsw-radius-xl);
  border-color: color-mix(in oklab, var(--mb-accent-500) 22%, var(--mb-line));
  background: radial-gradient(120% 130% at 50% 0%, var(--mb-accent-soft), transparent 62%), var(--mb-card);
}
.dsh-mb-empty-icon {
  width: 68px; height: 68px; border-radius: var(--dsw-radius-xl);
  background: linear-gradient(150deg, var(--mb-accent-500), var(--mb-accent-600) 66%);
  color: var(--dsw-alias-label-primary-inverted); box-shadow: var(--mb-shadow-accent);
}
.dsh-mb-empty-title { font-size: 21px; letter-spacing: -0.02em; }
.dsh-mb-empty-body { font-size: 13.5px; }
.dsh-mb-skeleton { border-radius: var(--dsw-radius-lg); }

/* ------------------------------------------------------------- inspector */

.dsh-mb-details { border-radius: var(--dsw-radius-xl); border-color: var(--mb-line); background: var(--mb-elevated); }
.dsh-mb-details-head {
  padding: 15px 16px 14px; padding-right: 12px; gap: 10px;
  border-bottom: 1px solid var(--mb-line);
  background: linear-gradient(180deg, var(--mb-accent-soft), var(--mb-elevated) 100%);
}
.dsh-mb-details-kicker {
  font-size: 10px; font-weight: 650; letter-spacing: 0.1em;
  color: var(--mb-accent-ink);
}
.dsh-mb-details-title { font-size: 16px; font-weight: 650; letter-spacing: -0.014em; line-height: 22px; }
.dsh-mb-details-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.dsh-mb-details-pill {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  height: 23px; padding: 0 10px; border: 1px solid transparent;
  border-radius: 999px; background: var(--mb-accent-600);
  color: var(--dsw-alias-label-primary-inverted); font-size: 10.5px; font-weight: 650; white-space: nowrap;
  box-shadow: var(--mb-shadow-accent);
}
.dsh-mb-details-pill svg { color: var(--dsw-alias-label-primary-inverted); }
.dsh-mb-details-body { gap: 18px; padding: 16px; }
.dsh-mb-details-foot {
  gap: 8px; padding: 12px 16px;
  border-top: 1px solid var(--mb-line);
  background: color-mix(in oklab, var(--mb-canvas) 72%, var(--mb-card) 28%);
}
.dsh-mb-details-section { gap: 9px; }
.dsh-mb-details-section-label {
  display: flex; align-items: center; gap: 10px;
  color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 650;
  letter-spacing: 0.09em; text-transform: uppercase;
}
.dsh-mb-details-section-label::after {
  content: ''; flex: 1 1 auto; height: 1px; background: var(--mb-line);
}
.dsh-mb-details-manage {
  gap: 10px; margin-top: auto; padding-top: 14px;
}
.dsh-mb-details-actions { gap: 6px; }
.dsh-mb-details-actions .dsh-mb-btn { height: 32px; padding: 0 12px; font-size: 12px; }
.dsh-mb-details-actions .dsh-mb-btn--icon { width: 32px; padding: 0; }
.dsh-mb-details-actions .dsh-mb-btn--danger {
  border-color: transparent; background: transparent; padding: 0 10px;
}
.dsh-mb-details-actions .dsh-mb-btn--danger:hover:not(:disabled) {
  border-color: transparent; background: color-mix(in oklab, var(--mb-canvas) 88%, var(--dsw-alias-state-error-primary) 12%);
}
.dsh-mb-move-group {
  display: inline-flex; align-items: center; gap: 2px; padding: 2px;
  border: 1px solid var(--mb-line); border-radius: 999px; background: var(--mb-card);
}
.dsh-mb-move-group .dsh-mb-btn {
  height: 28px; width: 28px; padding: 0; border-color: transparent; background: transparent;
}
.dsh-mb-move-group .dsh-mb-btn:hover:not(:disabled) { border-color: transparent; background: var(--mb-ambient); }
.dsh-mb-preview {
  border-radius: var(--dsw-radius-lg); border-color: var(--mb-line); background: var(--mb-surface-2);
  aspect-ratio: 16 / 10;
}
.dsh-mb-preview img {
  width: 100%; height: 100%; max-height: none; object-fit: contain;
}
.dsh-mb-preview .dsh-mb-thumb-placeholder { height: 100%; }

/* ----------------------------------------------------------- form fields */

.dsh-mb-field { gap: 7px; }
.dsh-mb-label { font-size: 12px; font-weight: 600; letter-spacing: 0.005em; }
.dsh-mb-input, .dsh-mb-textarea {
  height: 40px; padding: 8px 12px; border-radius: var(--dsw-radius-md);
  border-color: var(--mb-line-strong); background: var(--mb-card); font-size: 13px;
}
.dsh-mb-textarea { min-height: 96px; padding: 10px 12px; line-height: 1.55; }
.dsh-mb-input:hover, .dsh-mb-textarea:hover {
  border-color: color-mix(in oklab, var(--dsw-alias-label-primary) 27%, var(--mb-canvas));
}
.dsh-mb-input:focus, .dsh-mb-textarea:focus {
  border-color: var(--mb-accent-500); background: var(--mb-card);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--mb-accent-500) 18%, transparent);
}
.dsh-mb-tag-chip {
  padding: 4px 5px 4px 10px; border-color: var(--mb-line);
  background: var(--mb-accent-soft); font-weight: 500;
}
.dsh-mb-tag-remove { width: 19px; height: 19px; }
.dsh-mb-tag-add { gap: 8px; margin-top: 0; }
.dsh-mb-tag-add .dsh-mb-btn { height: 40px; }

/* -------------------------------------------------------------- switches */

.dsh-mb-switch {
  gap: 11px; padding: 11px 12px; border-radius: var(--dsw-radius-md);
  border-color: var(--mb-line); background: var(--mb-card);
}
.dsh-mb-switch:hover { border-color: var(--mb-line-strong); background: var(--mb-card); }
.dsh-mb-switch-icon {
  display: grid; place-items: center; flex: none; width: 30px; height: 30px;
  border-radius: var(--dsw-radius-sm); background: var(--mb-accent-soft); color: var(--mb-accent-500);
}
.dsh-mb-switch-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dsh-mb-switch-title { font-size: 12.5px; font-weight: 600; line-height: 1.35; }
.dsh-mb-switch-hint {
  color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.4;
  overflow-wrap: anywhere;
}
.dsh-mb-switch-track {
  width: 44px; height: 26px; margin-left: auto;
  border-color: color-mix(in oklab, var(--dsw-alias-label-primary) 22%, var(--mb-canvas));
  background: color-mix(in oklab, var(--mb-canvas) 76%, var(--dsw-alias-label-primary) 24%);
}
.dsh-mb-switch-knob {
  top: 3px; left: 3px; width: 18px; height: 18px; background: var(--dsw-alias-switch-thumb);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
}
.dsh-mb-switch[aria-checked='true'] {
  border-color: color-mix(in oklab, var(--mb-accent-500) 34%, var(--mb-line));
  background: var(--mb-accent-soft);
}
.dsh-mb-switch[aria-checked='true'] .dsh-mb-switch-track {
  background: var(--mb-accent-600); border-color: transparent;
}
.dsh-mb-switch[aria-checked='true'] .dsh-mb-switch-knob { transform: translateX(18px); background: var(--dsw-alias-label-primary-inverted); }
.dsh-mb-dirty { font-size: 11.5px; font-weight: 500; }
.dsh-mb-saved { font-size: 11.5px; font-weight: 500; }
.dsh-mb-link {
  color: var(--mb-accent-ink); font-weight: 600;
  text-decoration-color: color-mix(in oklab, currentColor 46%, transparent);
}
.dsh-mb-pending { border-radius: var(--dsw-radius-md); }
.dsh-mb-pending-actions .dsh-mb-btn { height: 32px; font-size: 12px; }

/* --------------------------------------------------------------- overlays */

.dsh-mb-lightbox-dialog {
  border-radius: var(--dsw-radius-xl); border-color: var(--mb-line); background: var(--mb-elevated);
  box-shadow: 0 48px 120px -40px rgba(0, 0, 0, 0.62), 0 2px 10px rgba(0, 0, 0, 0.14);
}
.dsh-mb-lightbox-head { padding: 14px 18px; border-bottom-color: var(--mb-line); }
.dsh-mb-lightbox-title { font-size: 15px; font-weight: 650; }
.dsh-mb-lightbox-counter { background: var(--mb-accent-soft); color: var(--mb-accent-ink); font-weight: 600; }
.dsh-mb-lightbox-body { padding: 14px 18px 16px; border-top-color: var(--mb-line); }
.dsh-mb-lightbox-nav { border-color: var(--mb-line); background: color-mix(in oklab, var(--mb-card) 86%, transparent); }

/* ---------------------------------------------------------------- dialogs */

.dsh-mb-merge-dialog {
  border-radius: var(--dsw-radius-xl); border-color: var(--mb-line); background: var(--mb-elevated);
  box-shadow: 0 48px 120px -42px rgba(0, 0, 0, 0.6), 0 2px 10px rgba(0, 0, 0, 0.12);
}
.dsh-mb-merge-head {
  padding: 16px 20px; gap: 12px; border-bottom: 1px solid var(--mb-line);
  background: linear-gradient(180deg, var(--mb-accent-soft), var(--mb-card) 100%);
}
.dsh-mb-merge-title { font-size: 20px; font-weight: 650; letter-spacing: -0.018em; }
.dsh-mb-merge-head .dsh-mb-btn--icon {
  width: 36px; height: 36px; border-radius: 50%; border-color: transparent;
  background: color-mix(in oklab, var(--mb-card) 70%, transparent); color: var(--dsw-alias-label-secondary);
}
.dsh-mb-merge-head .dsh-mb-btn--icon:hover:not(:disabled) {
  background: var(--mb-card); color: var(--dsw-alias-label-primary);
}
.dsh-mb-merge-body { padding: 18px 20px 20px; gap: 14px; }
.dsh-mb-merge-actions { gap: 8px; }
.dsh-mb-merge-error { font-weight: 500; }
.dsh-mb-merge-list { padding: 2px; }
.dsh-mb-shortcut-row { border-bottom-color: var(--mb-line); }
.dsh-mb-shortcut-key {
  border-color: var(--mb-line); border-radius: var(--dsw-radius-sm); background: var(--mb-surface-2);
}

/* --------------------------------------------------------- import dialog */

.dsh-mb-import-dialog { width: min(680px, 100%); max-height: min(88vh, 720px); }
.dsh-mb-import-head {
  align-items: flex-start; gap: 12px; padding: 18px 20px 16px;
  border-bottom: 1px solid var(--mb-line);
  background: linear-gradient(180deg, var(--mb-accent-soft), var(--mb-elevated) 78%);
}
.dsh-mb-import-badge {
  display: grid; place-items: center; flex: none; width: 40px; height: 40px;
  border-radius: var(--dsw-radius-md); color: var(--dsw-alias-label-primary-inverted);
  background: linear-gradient(150deg, var(--mb-accent-500), var(--mb-accent-600) 68%);
  box-shadow: var(--mb-shadow-accent);
}
.dsh-mb-import-heading { display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0; }
.dsh-mb-import-heading .dsh-mb-merge-title { flex: none; }
.dsh-mb-import-subtitle {
  margin: 0; color: var(--mb-ink-2); font-size: 12.5px;
  line-height: 1.4; overflow-wrap: anywhere;
}
.dsh-mb-import-modes {
  gap: 4px; padding: 5px; border-color: var(--mb-line);
  border-radius: 999px; background: var(--mb-surface-2);
}
.dsh-mb-import-mode {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  height: 36px; padding: 0 14px; border-radius: 999px; font-size: 13px; font-weight: 600;
  color: var(--mb-ink-2);
}
.dsh-mb-import-mode svg { opacity: 0.85; }
.dsh-mb-import-mode[aria-pressed='true'] {
  border-color: transparent; background: var(--mb-card); color: var(--mb-accent-ink);
  box-shadow: var(--mb-shadow-1);
}
.dsh-mb-import-panel { gap: 14px; }
.dsh-mb-import-label-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dsh-mb-import-count {
  display: inline-flex; align-items: center; flex: none; height: 22px; padding: 0 9px;
  border: 1px solid var(--mb-line); border-radius: 999px; background: var(--mb-card);
  color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600;
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.dsh-mb-import-count[data-warn='true'] {
  border-color: color-mix(in oklab, var(--dsw-alias-state-error-primary) 36%, var(--mb-line));
  background: color-mix(in oklab, var(--mb-canvas) 88%, var(--dsw-alias-state-error-primary) 12%);
  color: var(--dsw-alias-label-primary);
}
.dsh-mb-import-panel .dsh-mb-textarea { min-height: 128px; }
.dsh-mb-import-hint {
  border-style: solid; border-color: color-mix(in oklab, var(--mb-accent-500) 24%, var(--mb-line));
  background: var(--mb-accent-soft); border-radius: var(--dsw-radius-md);
}
.dsh-mb-import-summary { border-radius: var(--dsw-radius-md); border-color: var(--mb-line); background: var(--mb-card); }
.dsh-mb-import-counts .dsh-mb-meta-pill { height: 24px; font-weight: 600; }
.dsh-mb-import-count--added {
  border-color: color-mix(in oklab, var(--dsw-alias-state-success-primary) 34%, transparent);
  background: color-mix(in oklab, var(--mb-canvas) 86%, var(--dsw-alias-state-success-primary) 14%);
}
.dsh-mb-import-count--duplicates { border-color: var(--mb-line); background: var(--mb-surface-2); }
.dsh-mb-import-count--failed {
  border-color: color-mix(in oklab, var(--dsw-alias-state-error-primary) 32%, transparent);
  background: color-mix(in oklab, var(--mb-canvas) 88%, var(--dsw-alias-state-error-primary) 12%);
}
.dsh-mb-import-actions { gap: 8px; }
.dsh-mb-import-foot {
  display: flex; align-items: center; gap: 10px; flex: none; padding: 14px 20px;
  border-top: 1px solid var(--mb-line);
  background: color-mix(in oklab, var(--mb-canvas) 74%, var(--mb-card) 26%);
}
.dsh-mb-import-status {
  flex: 1 1 auto; min-width: 0; margin: 0;
  color: var(--mb-ink-2); font-size: 12px; font-variant-numeric: tabular-nums;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dsh-mb-import-foot .dsh-mb-merge-actions { margin-left: auto; flex-wrap: nowrap; }

/* ----------------------------------------------------------------- focus */

.dsh-mb-page :focus-visible { outline-color: var(--mb-accent-500); }
.dsh-mb-page .dsh-mb-btn:focus-visible { border-radius: 999px; }
.dsh-mb-page .dsh-mb-input:focus-visible,
.dsh-mb-page .dsh-mb-textarea:focus-visible { border-radius: var(--dsw-radius-md); }
.dsh-mb-page .dsh-mb-switch:focus-visible { border-radius: var(--dsw-radius-md); }
.dsh-mb-details-head > .dsh-mb-btn { flex: none; }
.dsh-mb-section-title { font-size: 16px; font-weight: 650; letter-spacing: -0.012em; }

/* ------------------------------------------------------------ responsive */

@media (max-width: 640px) {
  .dsh-mb-import-dialog { height: 100%; max-height: 100%; }
  .dsh-mb-header-actions > a.dsh-mb-btn--icon { display: none; }
  .dsh-mb-import-dialog .dsh-mb-merge-head,
  .dsh-mb-import-head { padding: 14px 16px 12px; }
  .dsh-mb-import-head .dsh-mb-merge-title { font-size: 18px; }
  .dsh-mb-import-badge { width: 36px; height: 36px; border-radius: var(--dsw-radius-md); }
  .dsh-mb-import-dialog .dsh-mb-merge-body { padding: 14px 16px 16px; }
  .dsh-mb-import-foot { padding: 12px 16px; }
  .dsh-mb-import-status { display: none; }
  .dsh-mb-import-foot .dsh-mb-merge-actions { width: 100%; }
  .dsh-mb-import-foot .dsh-mb-btn:not(.dsh-mb-btn--primary) { flex: 0 0 auto; }
  .dsh-mb-import-foot .dsh-mb-btn--primary { flex: 1 1 auto; }
  .dsh-mb-details-body { padding: 14px; }
  .dsh-mb-merge-head { padding: 14px 16px; }
  .dsh-mb-merge-body { padding: 14px 16px 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-mb-import-mode, .dsh-mb-switch-hint, .dsh-mb-details-pill, .dsh-mb-import-badge { transition: none; }
}

/* --------------------------------------------------------------- composer */

.dsh-mb-ref-btn { transition: background 0.15s var(--mb-ease), border-color 0.15s var(--mb-ease), color 0.15s var(--mb-ease); }
.dsh-mb-ref-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); border-color: var(--mb-line-strong); color: var(--dsw-alias-label-primary); }
.dsh-mb-ref-btn:disabled { opacity: 0.5; cursor: default; }
.dsh-mb-ref-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }

/* ------------------------------------------------------------ responsive */

@media (max-width: 1100px) {
  .dsh-mb-side { flex-basis: 330px; padding-left: 14px; }
  .dsh-mb-grid, .dsh-mb-skeleton-grid { grid-template-columns: repeat(auto-fill, minmax(158px, 1fr)); }
}
@media (max-width: 1024px) {
  .dsh-mb-body { flex-direction: column; overflow-y: auto; }
  .dsh-mb-main { overflow: visible; padding-right: 0; }
  .dsh-mb-side { position: fixed; left: 12px; right: 12px; bottom: 12px; z-index: 70; height: auto; max-height: 86vh; padding-left: 0; border-left: 0; }
  .dsh-mb-side::before { content: ''; position: fixed; inset: 0; z-index: -1; background: color-mix(in srgb, #000 34%, transparent); pointer-events: none; }
  .dsh-mb-details { max-height: 86vh; border-radius: var(--dsw-radius-xl); box-shadow: 0 32px 90px -24px rgba(0, 0, 0, 0.55); }
  .dsh-mb-hero-hint { flex-basis: 100%; margin-left: 0; }
  .dsh-mb-bulk { left: 12px; right: 12px; bottom: 12px; max-width: none; transform: none; border-radius: var(--dsw-radius-lg); justify-content: center; }
  @keyframes dsh-mb-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
}
@media (max-width: 640px) {
  .dsh-mb-page { padding: 0 14px 16px; gap: 12px; }
  .dsh-mb-hero { padding: 12px; }
  .dsh-mb-hero-hint { display: none; }
  .dsh-mb-active-item { flex-basis: 132px; }
  .dsh-mb-title { font-size: 19px; }
  .dsh-mb-head-icon { width: 34px; height: 34px; border-radius: var(--dsw-radius-md); }
  .dsh-mb-header-actions { width: 100%; margin-left: 0; }
  .dsh-mb-header-actions .dsh-mb-btn { flex: 1 1 auto; }
  .dsh-mb-btn-text { display: none; }
  .dsh-mb-header-actions .dsh-mb-btn--primary .dsh-mb-btn-text { display: inline; }
  .dsh-mb-grid, .dsh-mb-skeleton-grid { grid-template-columns: repeat(auto-fill, minmax(142px, 1fr)); gap: 10px; }
  .dsh-mb-skeleton { height: 168px; }
  .dsh-mb-toolbar { position: static; margin: 0; padding-top: 0; background: transparent; backdrop-filter: none; -webkit-backdrop-filter: none; }
  .dsh-mb-search { max-width: none; flex-basis: 100%; }
  .dsh-mb-filters { mask-image: none; -webkit-mask-image: none; }
  .dsh-mb-empty { min-height: 280px; padding: 36px 18px 32px; }
  .dsh-mb-lightbox { padding: 0; }
  .dsh-mb-lightbox-dialog { width: 100%; height: 100%; max-height: 100%; border: 0; border-radius: 0; }
  .dsh-mb-lightbox-image { max-height: 50vh; }
  .dsh-mb-lightbox-body { max-height: 38%; }
  .dsh-mb-lightbox-figure { padding: 12px 50px; }
  .dsh-mb-merge-overlay { padding: 0; }
  .dsh-mb-merge-dialog { width: 100%; max-height: 100%; border: 0; border-radius: 0; }
}

@media (hover: none) {
  .dsh-mb-card-actions { opacity: 1; transform: none; }
  .dsh-mb-card-actions .dsh-mb-btn:nth-child(3), .dsh-mb-card-actions .dsh-mb-btn:nth-child(4) { display: none; }
  .dsh-mb-reorder-hint { display: none; }
  .dsh-mb-active-thumb { cursor: pointer; }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-mb-btn, .dsh-mb-chip, .dsh-mb-card, .dsh-mb-thumb-btn img, .dsh-mb-active-thumb img,
  .dsh-mb-card-actions, .dsh-mb-switch-track, .dsh-mb-switch-knob,
  .dsh-mb-search-clear, .dsh-mb-ref-btn, .dsh-mb-bulk, .dsh-mb-lightbox, .dsh-mb-merge-overlay {
    transition: none !important;
    animation: none !important;
  }
  .dsh-mb-skeleton { animation: none !important; }
}
`

    const REFERENCE_CSS = `
.dsh-mb-ref-btn { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 11px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 1; white-space: nowrap; transition: background 0.15s ease-out, border-color 0.15s ease-out, color 0.15s ease-out; }
.dsh-mb-ref-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsh-mb-ref-btn:disabled { opacity: 0.5; cursor: default; }
.dsh-mb-ref-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .dsh-mb-ref-btn { transition: none; } }
`

    // ---------------------------------------------------------------------------
    // Icons (decorative inline SVG)
    // ---------------------------------------------------------------------------

    function MoodboardIcon(props) {
      const size = typeof props.size === 'number' && props.size > 0 ? props.size : 18
      const strokeWidth = props.active === true ? 2 : 1.5
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 20 20',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth,
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('rect', { x: 2.5, y: 2.5, width: 6, height: 6, rx: 1.4 }),
        h('rect', { x: 11.5, y: 2.5, width: 6, height: 6, rx: 1.4 }),
        h('rect', { x: 2.5, y: 11.5, width: 6, height: 6, rx: 1.4 }),
        h('rect', { x: 11.5, y: 11.5, width: 6, height: 6, rx: 1.4 }),
      )
    }

    function IconPlus(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M6 1.5v9M1.5 6h9',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          fill: 'none',
        }),
      )
    }

    function IconLink(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M5 7l2-2M4.6 3.4l.8-.8a2 2 0 012.9 2.9l-.8.8M7.4 8.6l-.8.8a2 2 0 01-2.9-2.9l.8-.8',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          fill: 'none',
        }),
      )
    }

    function IconClose(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M2.5 2.5l7 7M9.5 2.5l-7 7',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          fill: 'none',
        }),
      )
    }

    function IconPin(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M7.2 1.2l3.6 3.6-1.3.5-.9 2.6-1.4 1.4-1.2-1.2-3.5 3.5-.4-.4 3.5-3.5-1.2-1.2 1.4-1.4 2.6-.9.8-1.5z',
          fill: 'currentColor',
        }),
      )
    }

    function IconPinOff(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M7.2 1.2l3.6 3.6-1.3.5-.9 2.6-1.4 1.4-1.2-1.2-3.5 3.5-.4-.4 3.5-3.5-1.2-1.2 1.4-1.4 2.6-.9.8-1.5z',
          fill: 'currentColor',
          opacity: 0.55,
        }),
        h('path', { d: 'M1.5 10.5l9-9', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
      )
    }

    function IconImage(props) {
      const size = typeof props.size === 'number' ? props.size : 18
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { x: 2.5, y: 3.5, width: 15, height: 13, rx: 2 }),
        h('circle', { cx: 7, cy: 8, r: 1.3 }),
        h('path', { d: 'M3.5 14l4.2-4 3 2.8 2.6-2.4 3.2 3.6' }),
      )
    }

    function IconChevron(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      const right = props.direction === 'right'
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: right ? 'M4.5 2.5L8 6l-3.5 3.5' : 'M7.5 2.5L4 6l3.5 3.5',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          fill: 'none',
        }),
      )
    }

    function IconExpand(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M7 1.5h3.5V5M5 10.5H1.5V7M10.25 1.75L7 5M1.75 10.25L5 7',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          fill: 'none',
        }),
      )
    }

    function IconHelp(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('circle', {
          cx: 6,
          cy: 6,
          r: 4.7,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.3,
        }),
        h('path', {
          d: 'M4.8 4.6c0-.8.6-1.4 1.4-1.4s1.4.5 1.4 1.3c0 .7-.4 1-1 1.4-.5.3-.7.6-.7 1.1',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.2,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 5.9, cy: 8.7, r: 0.65, fill: 'currentColor' }),
      )
    }

    function IconSearch(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': 'true', focusable: 'false' },
        h('circle', { cx: 8.8, cy: 8.8, r: 5.1 }),
        h('path', { d: 'M12.6 12.6L17 17', strokeLinecap: 'round' }),
      )
    }

    function IconClipboard(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { x: 4.5, y: 4.2, width: 11, height: 13, rx: 2.4 }),
        h('path', { d: 'M7.2 4.2V3.4c0-.8.6-1.4 1.4-1.4h2.8c.8 0 1.4.6 1.4 1.4v.8' }),
        h('path', { d: 'M7.4 9.2h5.2M7.4 12.6h3.4' }),
      )
    }

    function IconCopy(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { x: 7.5, y: 7.5, width: 8.5, height: 8.5, rx: 2 }),
        h('path', { d: 'M12.5 7.5V5.6A2.1 2.1 0 0 0 10.4 3.5H5.6A2.1 2.1 0 0 0 3.5 5.6v4.8a2.1 2.1 0 0 0 2.1 2.1h1.9' }),
      )
    }

    function IconTrash(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M4 6.2h12' }),
        h('path', { d: 'M8 6.2V4.6c0-.8.6-1.4 1.4-1.4h1.2c.8 0 1.4.6 1.4 1.4v1.6' }),
        h('path', { d: 'M5.4 6.2l.8 9.2c.1 1 .9 1.7 1.8 1.7h4c.9 0 1.7-.7 1.8-1.7l.8-9.2' }),
        h('path', { d: 'M8.5 9.5v4.6M11.5 9.5v4.6' }),
      )
    }

    function IconSwap(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M4 7.2h9.4M10.8 4.6l2.8 2.6-2.8 2.6' }),
        h('path', { d: 'M16 12.8H6.6M9.2 10.2l-2.8 2.6 2.8 2.6' }),
      )
    }

    function IconCheck(props) {
      const size = typeof props.size === 'number' ? props.size : 12
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M2.4 6.4l2.4 2.4 4.8-5.2' }),
      )
    }

    function IconTag(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M3.5 9.9V4.9c0-.8.6-1.4 1.4-1.4h5c.4 0 .8.2 1 .4l5.3 5.3c.5.5.5 1.4 0 1.9l-4.4 4.4c-.5.5-1.4.5-1.9 0L4 9.9a1.3 1.3 0 0 1-.5-1z' }),
        h('circle', { cx: 7.2, cy: 7.2, r: 1.1, fill: 'currentColor', stroke: 'none' }),
      )
    }

    function IconSparkle(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M9.2 2.6l1.25 3.65L14.1 7.5l-3.65 1.25L9.2 12.4 7.95 8.75 4.3 7.5l3.65-1.25L9.2 2.6z' }),
        h('path', { d: 'M15.1 12.2l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z', opacity: 0.75 }),
      )
    }

    function IconPencil(props) {
      const size = typeof props.size === 'number' ? props.size : 14
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M12.4 3.6l4 4L7.6 16.4H3.6v-4L12.4 3.6z' }),
        h('path', { d: 'M10.9 5.1l4 4' }),
      )
    }

    // ---------------------------------------------------------------------------
    // Image thumbnail (direct versioned URL, blob fallback)
    // ---------------------------------------------------------------------------

    function Thumb(props) {
      const lazy = props.lazy === true
      const { src, onError } = useImageSource(props.image)
      const inner =
        src === ''
          ? h('span', { className: 'dsh-mb-thumb-placeholder', 'aria-hidden': 'true' }, h(IconImage, { size: 18 }))
          : h('img', {
              src,
              alt: props.alt,
              loading: lazy ? 'lazy' : 'eager',
              decoding: 'async',
              draggable: 'false',
              onError,
            })
      if (!lazy) return inner
      return h('span', { className: 'dsh-mb-thumb-frame' }, inner)
    }

    /** Scroll sentinel plus fallback button that reveals the next gallery page. */
    function LoadMore(props) {
      const [ref, inView] = useInView(true)
      useEffect(() => {
        if (inView && props.hasMore) props.onLoadMore()
      }, [inView, props.hasMore, props.onLoadMore])
      if (!props.hasMore) return null
      return h(
        'div',
        { ref, className: 'dsh-mb-load-more' },
        h(
          'button',
          { type: 'button', className: 'dsh-mb-btn', onClick: props.onLoadMore, 'aria-label': props.label },
          props.text,
        ),
      )
    }

    // ---------------------------------------------------------------------------
    // Metadata panel for the selected image
    // ---------------------------------------------------------------------------

    function MetadataPanel(props) {
      const t = getTranslator(props)
      const image = props.image
      const idBase = `dsh-mb-${image.id}`
      const [name, setName] = useState(image.name)
      const [tags, setTags] = useState(image.tags)
      const [tagInput, setTagInput] = useState('')
      const [tagError, setTagError] = useState('')
      const [notes, setNotes] = useState(image.notes)
      const [sourceUrl, setSourceUrl] = useState(image.sourceUrl)
      const [pinned, setPinned] = useState(image.pinned)
      const [saving, setSaving] = useState(false)
      const [saved, setSaved] = useState(false)
      const [confirmRemove, setConfirmRemove] = useState(false)
      const [removing, setRemoving] = useState(false)
      const [replaceBusy, setReplaceBusy] = useState(false)
      // Mirrors the module-level metadataClipboard so the Paste button reflects
      // a copy made in this session without needing a store round-trip.
      const [clipboardReady, setClipboardReady] = useState(() => metadataClipboard !== null)
      const [metaStatus, setMetaStatus] = useState('')
      const replaceInputRef = useRef(null)
      const savedImageRef = useRef(image)
      const dirtyRef = useRef(false)
      const savingRef = useRef(false)
      const savedTimer = useRef(null)
      const metaStatusTimer = useRef(null)

      const savedImage = savedImageRef.current
      const dirty =
        name !== savedImage.name ||
        notes !== savedImage.notes ||
        sourceUrl !== savedImage.sourceUrl ||
        pinned !== savedImage.pinned ||
        tags.length !== savedImage.tags.length ||
        tags.some((tag, index) => tag !== savedImage.tags[index])

      dirtyRef.current = dirty
      savingRef.current = saving

      function loadFromImage(next) {
        savedImageRef.current = next
        setName(next.name)
        setTags(next.tags)
        setNotes(next.notes)
        setSourceUrl(next.sourceUrl)
        setPinned(next.pinned)
        setTagInput('')
        setTagError('')
      }

      useEffect(() => {
        setEditorDirty(dirty)
      }, [dirty])

      useEffect(() => {
        return () => {
          setEditorDirty(false)
        }
      }, [])

      useEffect(() => {
        if (dirtyRef.current || savingRef.current) return
        loadFromImage(image)
      }, [image.id, image.updatedAt])

      useEffect(() => {
        if (!saved) return undefined
        savedTimer.current = setTimeout(() => setSaved(false), 2000)
        return () => {
          if (savedTimer.current !== null) clearTimeout(savedTimer.current)
          savedTimer.current = null
        }
      }, [saved])

      useEffect(() => {
        if (metaStatus === '') return undefined
        metaStatusTimer.current = setTimeout(() => setMetaStatus(''), 2400)
        return () => {
          if (metaStatusTimer.current !== null) clearTimeout(metaStatusTimer.current)
          metaStatusTimer.current = null
        }
      }, [metaStatus])

      const copyMetadata = () => {
        metadataClipboard = { tags: tags.slice(), notes, sourceUrl }
        setClipboardReady(true)
        setMetaStatus(t('metadataCopied'))
      }

      const pasteMetadata = () => {
        const clipboard = metadataClipboard
        if (clipboard === null) return
        const nextTags = []
        if (Array.isArray(clipboard.tags)) {
          for (const tag of clipboard.tags) {
            if (typeof tag !== 'string') continue
            const trimmed = tag.trim()
            if (trimmed === '' || trimmed.length > MAX_TAG_LENGTH) continue
            if (nextTags.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) continue
            nextTags.push(trimmed)
            if (nextTags.length >= MAX_TAGS) break
          }
        }
        setTags(nextTags)
        setNotes(stringOr(clipboard.notes, notes).slice(0, MAX_NOTES_LENGTH))
        setSourceUrl(stringOr(clipboard.sourceUrl, sourceUrl).slice(0, MAX_SOURCE_URL_LENGTH))
        setTagInput('')
        setTagError('')
        setMetaStatus(t('metadataPasted'))
      }

      const addTag = () => {
        const raw = tagInput.trim()
        if (raw === '') {
          setTagError(t('tagEmpty'))
          return
        }
        if (raw.length > MAX_TAG_LENGTH) {
          setTagError(t('tagTooLong'))
          return
        }
        if (tags.length >= MAX_TAGS) {
          setTagError(t('tagLimit'))
          return
        }
        if (tags.some((tag) => tag.toLowerCase() === raw.toLowerCase())) {
          setTagError(t('tagDuplicate'))
          return
        }
        setTags(tags.concat([raw]))
        setTagInput('')
        setTagError('')
      }

      const removeTag = (tag) => {
        setTags(tags.filter((entry) => entry !== tag))
      }

      const onSave = async () => {
        if (saving) return
        setSaving(true)
        setSaved(false)
        try {
          const trimmedName = name.trim()
          const savedImage = await patchImage(image.id, {
            name: trimmedName === '' ? 'image' : trimmedName.slice(0, MAX_NAME_LENGTH),
            tags,
            notes,
            sourceUrl: sourceUrl.trim(),
            pinned,
          })
          if (savedImage !== null) {
            loadFromImage(savedImage)
            setSaved(true)
          }
        } finally {
          setSaving(false)
        }
      }

      const onCancel = () => {
        loadFromImage(image)
        setSaved(false)
      }

      const requestReplace = () => {
        const input = replaceInputRef.current
        if (input !== null) input.click()
      }

      const onReplaceFile = async (event) => {
        const input = event.currentTarget
        const files = input.files
        const file = files !== null && files !== undefined && files.length > 0 ? files[0] : null
        input.value = ''
        if (file === null) return
        setReplaceBusy(true)
        try {
          await replaceImage(image, file)
        } finally {
          setReplaceBusy(false)
        }
      }

      const onConfirmRemove = async () => {
        setRemoving(true)
        try {
          await removeImage(image)
        } finally {
          setRemoving(false)
          setConfirmRemove(false)
        }
      }

      const nameId = `${idBase}-name`
      const notesId = `${idBase}-notes`
      const sourceId = `${idBase}-source`
      const tagsId = `${idBase}-tags`
      const tagErrorId = `${idBase}-tag-error`

      return h(
        'div',
        { className: 'dsh-mb-details', role: 'region', 'aria-label': t('detailsFor', { name: image.name }) },
        h(
          'div',
          { className: 'dsh-mb-details-head' },
          h(
            'div',
            { className: 'dsh-mb-details-heading' },
            h(
              'div',
              { className: 'dsh-mb-details-top' },
              h('span', { className: 'dsh-mb-details-kicker' }, t('detailsKicker')),
              pinned
                ? h('span', { className: 'dsh-mb-details-pill' }, h(IconPin, { size: 10 }), t('styleGuideBadge'))
                : null,
            ),
            h('h2', { className: 'dsh-mb-details-title', title: image.name }, image.name),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--icon dsh-mb-btn--ghost',
              'aria-label': t('closeDetails'),
              title: t('closeDetails'),
              onClick: props.onClose,
            },
            h(IconClose, { size: 13 }),
          ),
        ),
        h(
          'div',
          { className: 'dsh-mb-details-body' },
          h('div', { className: 'dsh-mb-preview' }, h(Thumb, { image, alt: t('previewAlt', { name: image.name }) })),
        h('span', { className: 'dsh-mb-details-section-label' }, t('sectionDetails')),
        h(
          'div',
          { className: 'dsh-mb-field' },
          h('label', { className: 'dsh-mb-label', htmlFor: nameId }, t('name')),
          h('input', {
            id: nameId,
            className: 'dsh-mb-input',
            type: 'text',
            value: name,
            maxLength: MAX_NAME_LENGTH,
            placeholder: t('namePlaceholder'),
            onChange: (event) => setName(event.currentTarget.value.slice(0, MAX_NAME_LENGTH)),
          }),
        ),
        h(
          'div',
          { className: 'dsh-mb-field' },
          h('span', { className: 'dsh-mb-label', id: tagsId }, t('tags')),
          h(
            'div',
            { className: 'dsh-mb-tag-editor' },
            tags.map((tag) =>
              h(
                'span',
                { key: tag, className: 'dsh-mb-tag-chip' },
                h('span', null, tag),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-mb-tag-remove',
                    'aria-label': t('tagRemove', { tag }),
                    title: t('tagRemove', { tag }),
                    onClick: () => removeTag(tag),
                  },
                  h(IconClose, { size: 9 }),
                ),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-tag-add' },
            h('input', {
              className: 'dsh-mb-input',
              type: 'text',
              value: tagInput,
              maxLength: MAX_TAG_LENGTH,
              list: TAG_SUGGESTIONS_ID,
              placeholder: t('tagPlaceholder'),
              'aria-labelledby': tagsId,
              'aria-describedby': tagError === '' ? undefined : tagErrorId,
              'aria-invalid': tagError === '' ? undefined : 'true',
              onChange: (event) => {
                setTagInput(event.currentTarget.value)
                setTagError('')
              },
              onKeyDown: (event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                addTag()
              },
            }),
            h('button', { type: 'button', className: 'dsh-mb-btn', onClick: addTag }, t('addTag')),
          ),
          tagError !== '' ? h('span', { className: 'dsh-mb-dirty', id: tagErrorId, role: 'alert' }, tagError) : null,
        ),
        h(
          'div',
          { className: 'dsh-mb-field' },
          h('label', { className: 'dsh-mb-label', htmlFor: notesId }, t('notes')),
          h('textarea', {
            id: notesId,
            className: 'dsh-mb-textarea',
            value: notes,
            maxLength: MAX_NOTES_LENGTH,
            placeholder: t('notesPlaceholder'),
            onChange: (event) => setNotes(event.currentTarget.value),
          }),
        ),
        h(
          'div',
          { className: 'dsh-mb-field' },
          h('label', { className: 'dsh-mb-label', htmlFor: sourceId }, t('sourceUrl')),
          h('input', {
            id: sourceId,
            className: 'dsh-mb-input',
            type: 'url',
            inputMode: 'url',
            value: sourceUrl,
            maxLength: MAX_SOURCE_URL_LENGTH,
            placeholder: t('sourcePlaceholder'),
            onChange: (event) => setSourceUrl(event.currentTarget.value),
          }),
          h('span', { className: 'dsh-mb-hint' }, t('sourceHint')),
          isHttpUrl(image.sourceUrl)
            ? h(
                'a',
                { className: 'dsh-mb-link', href: image.sourceUrl, target: '_blank', rel: 'noopener noreferrer' },
                t('openSource'),
              )
            : null,
        ),
        h(
          'div',
          { className: 'dsh-mb-details-section' },
          h('span', { className: 'dsh-mb-details-section-label' }, t('metadataLabel')),
          h(
            'div',
            { className: 'dsh-mb-details-actions dsh-mb-details-meta-row' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-btn',
                disabled: saving,
                title: t('copyMetadata'),
                'aria-label': t('copyMetadata'),
                onClick: copyMetadata,
              },
              h(IconCopy, { size: 13 }),
              t('copyMetadata'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-btn',
                disabled: saving || !clipboardReady,
                title: clipboardReady ? t('pasteMetadata') : t('metadataPasteEmpty'),
                'aria-label': clipboardReady ? t('pasteMetadata') : t('metadataPasteEmpty'),
                onClick: pasteMetadata,
              },
              h(IconClipboard, { size: 13 }),
              t('pasteMetadata'),
            ),
            metaStatus !== '' ? h('span', { className: 'dsh-mb-saved', role: 'status' }, metaStatus) : null,
          ),
        ),
        h(
          'div',
          { className: 'dsh-mb-details-section' },
          h('span', { className: 'dsh-mb-details-section-label' }, t('sectionStyleGuide')),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-switch',
              role: 'switch',
              'aria-checked': pinned ? 'true' : 'false',
              onClick: () => setPinned(!pinned),
            },
            h('span', { className: 'dsh-mb-switch-icon', 'aria-hidden': 'true' }, h(IconPin, { size: 13 })),
            h(
              'span',
              { className: 'dsh-mb-switch-text' },
              h('span', { className: 'dsh-mb-switch-title' }, t('pinSwitch')),
              h('span', { className: 'dsh-mb-switch-hint' }, t('pinSwitchHint')),
            ),
            h(
              'span',
              { className: 'dsh-mb-switch-track', 'aria-hidden': 'true' },
              h('span', { className: 'dsh-mb-switch-knob' }),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dsh-mb-details-manage' },
          h('span', { className: 'dsh-mb-details-section-label' }, t('sectionManage')),
          h(
            'div',
            { className: 'dsh-mb-details-actions' },
            h(
              'span',
              { className: 'dsh-mb-move-group' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--icon',
                  disabled: saving || removing || props.mutating || !props.canMove,
                  title: t('moveLeftLabel', { name: image.name }),
                  'aria-label': t('moveLeftLabel', { name: image.name }),
                  onClick: () => props.onMove(-1),
                },
                h(IconChevron, { size: 12, direction: 'left' }),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--icon',
                  disabled: saving || removing || props.mutating || !props.canMove,
                  title: t('moveRightLabel', { name: image.name }),
                  'aria-label': t('moveRightLabel', { name: image.name }),
                  onClick: () => props.onMove(1),
                },
                h(IconChevron, { size: 12, direction: 'right' }),
              ),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-btn',
                disabled: saving || replaceBusy || removing,
                onClick: requestReplace,
              },
              h(IconSwap, { size: 13 }),
              replaceBusy ? t('replaceBusy') : t('replace'),
            ),
            confirmRemove
              ? h(
                  React.Fragment,
                  null,
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-mb-btn dsh-mb-btn--danger',
                      autoFocus: true,
                      disabled: removing,
                      onClick: onConfirmRemove,
                    },
                    removing ? t('remove') : t('confirm'),
                  ),
                  h(
                    'button',
                    { type: 'button', className: 'dsh-mb-btn', onClick: () => setConfirmRemove(false) },
                    t('cancel'),
                  ),
                )
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-mb-btn dsh-mb-btn--danger',
                    disabled: saving,
                    onClick: () => setConfirmRemove(true),
                  },
                  t('remove'),
                ),
          ),
        ),
        confirmRemove
          ? h('p', { className: 'dsh-mb-hint', role: 'alert' }, t('confirmRemove', { name: image.name }))
          : null,
        ),
        h(
          'div',
          { className: 'dsh-mb-details-foot' },
          saved
            ? h('span', { className: 'dsh-mb-saved', role: 'status' }, h(IconCheck, { size: 11 }), t('saved'))
            : dirty
              ? h('span', { className: 'dsh-mb-dirty' }, t('dirty'))
              : null,
          h(
            'button',
            { type: 'button', className: 'dsh-mb-btn', disabled: saving || !dirty, onClick: onCancel },
            t('cancel'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--primary',
              disabled: saving || !dirty || props.mutating,
              'aria-busy': saving ? 'true' : undefined,
              onClick: onSave,
            },
            saving ? t('saving') : t('save'),
          ),
        ),
        h('input', {
          ref: replaceInputRef,
          type: 'file',
          'aria-label': t('replace'),
          accept: 'image/*',
          className: 'dsh-mb-visually-hidden',
          tabIndex: -1,
          'aria-hidden': 'true',
          onChange: onReplaceFile,
        }),
      )
    }

    // ---------------------------------------------------------------------------
    // Tag manager / merge dialog
    // ---------------------------------------------------------------------------

    function TagMergeDialog(props) {
      const t = getTranslator(props)
      const board = props.board
      const tags = board === null ? [] : board.allTags.slice().sort((left, right) => left.localeCompare(right))
      const [from, setFrom] = useState('')
      const [to, setTo] = useState('')
      const [busy, setBusy] = useState(false)
      const [status, setStatus] = useState('')
      const [error, setError] = useState('')
      const dialogRef = useRef(null)
      const closeRef = useRef(null)
      const toInputRef = useRef(null)
      const headingId = 'dsh-mb-tag-merge-title'
      const toId = 'dsh-mb-tag-merge-to'

      useEffect(() => {
        const closeButton = closeRef.current
        if (closeButton !== null) closeButton.focus()
        return () => {
          const opener = props.openerRef === null || props.openerRef === undefined ? null : props.openerRef.current
          if (opener !== null && opener !== undefined && opener.isConnected === true) opener.focus()
        }
      }, [])

      // A disabled control (the Merge button while its request is in flight) can
      // drop focus to <body>, where the overlay's own keydown handler never sees
      // the event. Keep Esc and the Tab trap working from anywhere while the
      // dialog is mounted; unmounting returns focus to the opener through the
      // effect above.
      useEffect(() => {
        const onDocumentKeyDown = (event) => {
          if (event === null || event === undefined) return
          if (event.defaultPrevented) return
          if (event.key === 'Escape') {
            event.preventDefault()
            props.onClose()
            return
          }
          if (event.key === 'Tab') trapFocus(event)
        }
        document.addEventListener('keydown', onDocumentKeyDown)
        return () => {
          document.removeEventListener('keydown', onDocumentKeyDown)
        }
      }, [])

      const selectFrom = (tag) => {
        setFrom(tag)
        setTo((current) => (current === '' ? tag : current))
        setStatus('')
        setError('')
        const input = toInputRef.current
        if (input !== null) input.focus()
      }

      const onMerge = async () => {
        if (busy) return
        const source = from.trim()
        const target = to.trim()
        if (source === '' || target === '' || source.toLowerCase() === target.toLowerCase()) return
        setBusy(true)
        setStatus('')
        setError('')
        try {
          const result = await mergeTags(source, target)
          setStatus(t('tagMergeDone', { from: source, to: target, count: imageCountText(t, result.updated) }))
          setFrom('')
        } catch (failure) {
          setError(t('tagMergeFailed', { message: messageOf(failure) }))
        } finally {
          setBusy(false)
          // Disabling the focused Merge button moves focus to <body>; put it
          // back inside the dialog (without stealing it from another field) so
          // Tab and screen readers stay contained.
          const closeButton = closeRef.current
          if (closeButton !== null) {
            const dialog = dialogRef.current
            const active = document.activeElement
            const insideDialog =
              dialog !== null && active !== null && active !== undefined && dialog.contains(active)
            if (!insideDialog) closeButton.focus()
          }
        }
      }

      // Tab trap shared by the overlay handler and the document-level handler:
      // a click on non-focusable padding can move focus to <body>, where the
      // overlay does not see the next keydown.
      function trapFocus(event) {
        if (event.key !== 'Tab') return
        const dialog = dialogRef.current
        if (dialog === null) return
        const focusable = []
        dialog.querySelectorAll(LIGHTBOX_FOCUSABLE).forEach((node) => {
          if (node.getClientRects().length > 0) focusable.push(node)
        })
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const active = document.activeElement
        if (event.shiftKey) {
          if (active === first || !dialog.contains(active)) {
            event.preventDefault()
            last.focus()
          }
          return
        }
        if (active === last || !dialog.contains(active)) {
          event.preventDefault()
          first.focus()
        }
      }

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          props.onClose()
          return
        }
        trapFocus(event)
      }

      const trimmedTo = to.trim()
      const mergeDisabled = busy || from === '' || trimmedTo === '' || from.toLowerCase() === trimmedTo.toLowerCase()

      return h(
        'div',
        {
          className: 'dsh-mb-merge-overlay',
          onClick: (event) => {
            if (event.target === event.currentTarget) props.onClose()
          },
          onKeyDown,
        },
        h(
          'div',
          {
            ref: dialogRef,
            className: 'dsh-mb-merge-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': headingId,
          },
          h(
            'div',
            { className: 'dsh-mb-merge-head' },
            h('span', { className: 'dsh-mb-import-badge', 'aria-hidden': 'true' }, h(IconTag, { size: 18 })),
            h('h2', { id: headingId, className: 'dsh-mb-merge-title' }, t('tagMergeTitle')),
            h(
              'button',
              {
                ref: closeRef,
                type: 'button',
                className: 'dsh-mb-btn dsh-mb-btn--icon',
                'aria-label': t('tagMergeClose'),
                title: t('tagMergeClose'),
                onClick: props.onClose,
              },
              h(IconClose, { size: 12 }),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-merge-body' },
            tags.length === 0
              ? h('p', { className: 'dsh-mb-hint' }, t('tagMergeEmpty'))
              : h(
                  React.Fragment,
                  null,
                  h('p', { className: 'dsh-mb-hint' }, t('tagMergeHint')),
                  h('span', { className: 'dsh-mb-label' }, t('tagMergeList')),
                  h(
                    'div',
                    { className: 'dsh-mb-merge-list', role: 'group', 'aria-label': t('tagMergeList') },
                    tags.map((tag) =>
                      h(
                        'button',
                        {
                          key: tag,
                          type: 'button',
                          className: 'dsh-mb-chip',
                          'aria-pressed': from === tag ? 'true' : 'false',
                          'aria-label': t('tagMergeSelect', { tag }),
                          title: t('tagMergeSelect', { tag }),
                          onClick: () => selectFrom(tag),
                        },
                        t('tagChip', { tag, count: countForTag(board, tag) }),
                      ),
                    ),
                  ),
                  h(
                    'div',
                    { className: 'dsh-mb-field' },
                    h('label', { className: 'dsh-mb-label', htmlFor: toId }, t('tagMergeTo')),
                    h('input', {
                      ref: toInputRef,
                      id: toId,
                      className: 'dsh-mb-input',
                      type: 'text',
                      value: to,
                      maxLength: MAX_TAG_LENGTH,
                      placeholder: t('tagMergePlaceholder'),
                      onChange: (event) => {
                        setTo(event.currentTarget.value)
                        setStatus('')
                        setError('')
                      },
                      onKeyDown: (event) => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        void onMerge()
                      },
                    }),
                  ),
                  error !== '' ? h('p', { className: 'dsh-mb-merge-error', role: 'alert' }, error) : null,
                  status !== '' ? h('p', { className: 'dsh-mb-saved', role: 'status' }, status) : null,
                  h(
                    'div',
                    { className: 'dsh-mb-merge-actions' },
                    h('button', { type: 'button', className: 'dsh-mb-btn', disabled: busy, onClick: props.onClose }, t('cancel')),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-mb-btn dsh-mb-btn--primary',
                        disabled: mergeDisabled,
                        'aria-busy': busy ? 'true' : undefined,
                        onClick: () => {
                          void onMerge()
                        },
                      },
                      busy ? t('tagMergeBusy') : t('tagMergeAction'),
                    ),
                  ),
                ),
          ),
        ),
      )
    }

    /** Modal list of keyboard shortcuts; Esc/backdrop/close restore the opener. */
    function ShortcutsDialog(props) {
      const t = getTranslator(props)
      const dialogRef = useRef(null)
      const closeRef = useRef(null)
      const headingId = 'dsh-mb-shortcuts-title'
      useEffect(() => {
        const closeButton = closeRef.current
        if (closeButton !== null) closeButton.focus()
        return () => {
          const opener = props.openerRef === null || props.openerRef === undefined ? null : props.openerRef.current
          if (opener !== null && opener !== undefined && opener.isConnected === true) opener.focus()
        }
      }, [])
      useEffect(() => {
        const onDocumentKeyDown = (event) => {
          if (event === null || event === undefined || event.key !== 'Escape') return
          if (event.defaultPrevented) return
          event.preventDefault()
          props.onClose()
        }
        document.addEventListener('keydown', onDocumentKeyDown)
        return () => document.removeEventListener('keydown', onDocumentKeyDown)
      }, [])
      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          props.onClose()
          return
        }
        if (event.key !== 'Tab') return
        const dialog = dialogRef.current
        if (dialog === null) return
        const nodes = Array.prototype.filter.call(
          dialog.querySelectorAll('button, [href], input, select, textarea'),
          (node) => node.disabled !== true && node.getClientRects().length > 0,
        )
        if (nodes.length === 0) return
        const first = nodes[0]
        const last = nodes[nodes.length - 1]
        if (event.shiftKey === true && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (event.shiftKey !== true && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
      const rows = [
        ['shortcutPaste', '⌘V / Ctrl+V'],
        ['shortcutSearch', '/'],
        ['shortcutSelectAll', '⌘A / Ctrl+A'],
        ['shortcutInvert', '⌘⇧A / Ctrl+Shift+A'],
        ['shortcutReorder', 'Alt + ← / →'],
        ['shortcutLightbox', '← / →'],
        ['shortcutEscape', 'Esc'],
        ['shortcutHelp', '?'],
      ]
      return h(
        'div',
        {
          className: 'dsh-mb-merge-overlay',
          onClick: (event) => {
            if (event.target === event.currentTarget) props.onClose()
          },
          onKeyDown,
        },
        h(
          'div',
          {
            ref: dialogRef,
            className: 'dsh-mb-merge-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': headingId,
          },
          h(
            'div',
            { className: 'dsh-mb-merge-head' },
            h('h2', { id: headingId, className: 'dsh-mb-merge-title' }, t('shortcutsTitle')),
            h(
              'button',
              {
                ref: closeRef,
                type: 'button',
                className: 'dsh-mb-btn dsh-mb-btn--icon',
                'aria-label': t('shortcutsClose'),
                title: t('shortcutsClose'),
                onClick: props.onClose,
              },
              h(IconClose, { size: 12 }),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-merge-body' },
            h(
              'ul',
              { className: 'dsh-mb-shortcut-list' },
              rows.map(([label, key]) =>
                h(
                  'li',
                  { key: label, className: 'dsh-mb-shortcut-row' },
                  h('span', null, t(label)),
                  h('kbd', { className: 'dsh-mb-shortcut-key' }, key),
                ),
              ),
            ),
          ),
        ),
      )
    }

    /**
     * Accessible intake dialog. Two modes share one form: public links are
     * captured by the Host, or a configured search source (Mobbin / Are.na) is
     * queried and its previews added. All fetching stays Host-side; this
     * component only calls `/moodboard/api` and renders the result summary.
     */
    function ImportDialog(props) {
      const t = getTranslator(props)
      const [mode, setMode] = useState('link')
      const [linkText, setLinkText] = useState('')
      const [tags, setTags] = useState([])
      const [tagInput, setTagInput] = useState('')
      const [tagError, setTagError] = useState('')
      const [pinned, setPinned] = useState(false)
      const [query, setQuery] = useState('')
      const [sourceId, setSourceId] = useState('')
      const [platform, setPlatform] = useState('ios')
      const [limit, setLimit] = useState(String(DEFAULT_DISCOVER_LIMIT))
      const [catalog, setCatalog] = useState(null)
      const [sourcesLoading, setSourcesLoading] = useState(true)
      const [sourcesError, setSourcesError] = useState('')
      const [sourcesReload, setSourcesReload] = useState(0)
      const [busy, setBusy] = useState(false)
      const [formError, setFormError] = useState('')
      const [result, setResult] = useState(null)
      const [copying, setCopying] = useState(false)
      const [copyStatus, setCopyStatus] = useState('')
      const dialogRef = useRef(null)
      const closeRef = useRef(null)
      const headingId = 'dsh-mb-import-title'
      const linkId = 'dsh-mb-import-links'
      const sourceSelectId = 'dsh-mb-import-source'
      const queryId = 'dsh-mb-import-query'
      const platformId = 'dsh-mb-import-platform'
      const limitId = 'dsh-mb-import-limit'
      const tagsId = 'dsh-mb-import-tags'
      const tagErrorId = 'dsh-mb-import-tag-error'

      // Move focus into the dialog on open and hand it back to the opener on
      // close, whichever path closed it (button, Esc or backdrop).
      useEffect(() => {
        const closeButton = closeRef.current
        if (closeButton !== null) closeButton.focus()
        return () => {
          const opener = props.openerRef === null || props.openerRef === undefined ? null : props.openerRef.current
          if (opener !== null && opener !== undefined && opener.isConnected === true) opener.focus()
        }
      }, [])

      // Disabled submit buttons can drop focus to <body>, where the overlay's
      // own keydown handler never sees the event; keep Esc and the Tab trap
      // working from anywhere while the dialog is open.
      useEffect(() => {
        const onDocumentKeyDown = (event) => {
          if (event === null || event === undefined) return
          if (event.defaultPrevented) return
          if (event.key === 'Escape') {
            event.preventDefault()
            props.onClose()
            return
          }
          if (event.key === 'Tab') trapFocus(event)
        }
        document.addEventListener('keydown', onDocumentKeyDown)
        return () => {
          document.removeEventListener('keydown', onDocumentKeyDown)
        }
      }, [])

      // Sources load once per dialog mount. The Host re-reads its config on
      // every call, so reopening the dialog is enough to pick up a new key.
      useEffect(() => {
        let alive = true
        setSourcesLoading(true)
        setSourcesError('')
        requestJson(SOURCES_PATH)
          .then((payload) => {
            if (!alive) return
            const rows = Array.isArray(payload.sources) ? payload.sources : []
            setCatalog({
              rows,
              workflow: typeof payload.workflow === 'string' ? payload.workflow : '',
              configPath: typeof payload.configPath === 'string' ? payload.configPath : '',
            })
          })
          .catch((error) => {
            if (!alive) return
            setCatalog(null)
            setSourcesError(t('importSourcesFailed', { message: messageOf(error) }))
          })
          .finally(() => {
            if (alive) setSourcesLoading(false)
          })
        return () => {
          alive = false
        }
      }, [sourcesReload])

      const catalogRows = catalog === null ? [] : catalog.rows
      const searchSources = catalogRows.filter(
        (row) => row !== null && typeof row === 'object' && row.kind === 'search' && row.available === true,
      )
      const activeSource = searchSources.find((row) => row.id === sourceId) || null
      const supportedPlatforms =
        activeSource !== null && Array.isArray(activeSource.platforms)
          ? activeSource.platforms.filter((value) => value === 'ios' || value === 'web')
          : []
      const mobbinRow = catalogRows.find(
        (row) => row !== null && typeof row === 'object' && row.id === 'mobbin',
      )
      const mobbinUnavailable = mobbinRow !== null && mobbinRow !== undefined && mobbinRow.available !== true
      const configPath = catalog !== null && catalog.configPath !== '' ? catalog.configPath : IMPORT_CONFIG_PATH_FALLBACK
      const workflow = catalog === null ? '' : catalog.workflow.trim()

      // Default the source select to the first available search source and keep
      // a user choice across rerenders (falling back when the Host stops listing it).
      useEffect(() => {
        if (searchSources.length === 0) return
        if (searchSources.some((row) => row.id === sourceId)) return
        setSourceId(searchSources[0].id)
      }, [catalog, sourceId])

      useEffect(() => {
        if (supportedPlatforms.length === 0) return
        if (supportedPlatforms.indexOf(platform) !== -1) return
        setPlatform(supportedPlatforms[0])
      }, [activeSource, platform])

      const addTag = () => {
        const raw = tagInput.trim()
        if (raw === '') {
          setTagError(t('tagEmpty'))
          return
        }
        if (raw.length > MAX_TAG_LENGTH) {
          setTagError(t('tagTooLong'))
          return
        }
        if (tags.length >= MAX_TAGS) {
          setTagError(t('tagLimit'))
          return
        }
        if (tags.some((tag) => tag.toLowerCase() === raw.toLowerCase())) {
          setTagError(t('tagDuplicate'))
          return
        }
        setTags(tags.concat([raw]))
        setTagInput('')
        setTagError('')
      }

      const removeTag = (tag) => {
        setTags(tags.filter((entry) => entry !== tag))
      }

      const onCopyWorkflow = async () => {
        if (copying) return
        if (workflow === '') {
          setCopyStatus(t('importWorkflowUnavailable'))
          return
        }
        setCopying(true)
        setCopyStatus('')
        try {
          await copyText(workflow)
          setCopyStatus(t('importWorkflowCopied'))
        } catch (error) {
          setCopyStatus(t('importWorkflowCopyFailed', { message: messageOf(error) }))
        } finally {
          setCopying(false)
        }
      }

      const onSubmit = async () => {
        if (busy) return
        setFormError('')
        setCopyStatus('')
        let body = null
        if (mode === 'link') {
          const urls = parseImportUrls(linkText)
          if (urls.length === 0) {
            setFormError(t('importNeedLinks'))
            return
          }
          if (urls.length > MAX_IMPORT_URLS) {
            setFormError(t('importTooManyLinks'))
            return
          }
          body = { urls, tags, pinned }
        } else {
          if (activeSource === null) {
            setFormError(t('importNoSources'))
            return
          }
          const trimmedQuery = query.trim()
          if (trimmedQuery === '') {
            setFormError(t('importNeedQuery'))
            return
          }
          if (trimmedQuery.length > MAX_IMPORT_QUERY_LENGTH) {
            setFormError(t('importQueryTooLong'))
            return
          }
          const parsedLimit = Number.parseInt(limit, 10)
          if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_DISCOVER_LIMIT) {
            setFormError(t('importLimitInvalid'))
            return
          }
          body = { source: activeSource.id, query: trimmedQuery, platform, limit: parsedLimit, tags, pinned }
        }
        setBusy(true)
        setResult(null)
        try {
          const payload = await requestJson(IMPORT_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
          const imported = Array.isArray(payload.imported) ? payload.imported.length : 0
          const duplicates = Array.isArray(payload.duplicates) ? payload.duplicates.length : 0
          const failures = Array.isArray(payload.failures) ? payload.failures : []
          setResult({ imported, duplicates, failures })
          if (mode === 'link') setLinkText('')
          else setQuery('')
          // Refresh the gallery behind the dialog without its skeleton; the
          // dialog stays open until the user picks "Done".
          if (imported > 0) void refresh({ silent: true })
        } catch (error) {
          const message = msg('importFailed', { message: messageOf(error) })
          setFormError(message)
          // Route-level failures also surface through the page error banner.
          setState({ error: message })
        } finally {
          setBusy(false)
        }
      }

      // Tab trap shared by the overlay handler and the document-level handler:
      // a click on non-focusable padding can move focus to <body>, where the
      // overlay does not see the next keydown.
      function trapFocus(event) {
        if (event.key !== 'Tab') return
        const dialog = dialogRef.current
        if (dialog === null) return
        const focusable = []
        dialog.querySelectorAll(LIGHTBOX_FOCUSABLE).forEach((node) => {
          if (node.getClientRects().length > 0) focusable.push(node)
        })
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const active = document.activeElement
        if (event.shiftKey) {
          if (active === first || !dialog.contains(active)) {
            event.preventDefault()
            last.focus()
          }
          return
        }
        if (active === last || !dialog.contains(active)) {
          event.preventDefault()
          first.focus()
        }
      }

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          props.onClose()
          return
        }
        trapFocus(event)
      }

      const modeButton = (id, label, icon) =>
        h(
          'button',
          {
            key: id,
            type: 'button',
            className: 'dsh-mb-import-mode',
            'aria-pressed': mode === id ? 'true' : 'false',
            onClick: () => {
              setMode(id)
              setFormError('')
            },
          },
          h(icon, { size: 14 }),
          label,
        )

      // Live count for the link mode, using the same parser the submit path
      // uses. The Host still validates the 1..20 range on submit; this pill
      // just shows it while the user pastes.
      const linkCount = parseImportUrls(linkText).length

      const renderLinkForm = () =>
        h(
          'div',
          { className: 'dsh-mb-import-panel' },
          h(
            'div',
            { className: 'dsh-mb-field' },
            h(
              'div',
              { className: 'dsh-mb-import-label-row' },
              h('label', { className: 'dsh-mb-label', htmlFor: linkId }, t('importLinkLabel')),
              h(
                'span',
                {
                  className: 'dsh-mb-import-count',
                  'data-warn': linkCount > MAX_IMPORT_URLS ? 'true' : undefined,
                },
                t('importLinkCount', { count: linkCount, max: MAX_IMPORT_URLS }),
              ),
            ),
            h('textarea', {
              id: linkId,
              className: 'dsh-mb-textarea',
              value: linkText,
              placeholder: t('importLinkPlaceholder'),
              rows: 4,
              spellCheck: false,
              onChange: (event) => {
                setLinkText(event.currentTarget.value)
                setFormError('')
              },
            }),
          ),
        )

      const renderDiscoverForm = () => {
        if (sourcesLoading) {
          return h('p', { className: 'dsh-mb-hint', role: 'status' }, t('importSourcesLoading'))
        }
        if (sourcesError !== '') {
          return h(
            'div',
            { className: 'dsh-mb-import-hint' },
            h('p', { className: 'dsh-mb-hint', role: 'alert' }, sourcesError),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-btn dsh-mb-btn--small',
                onClick: () => setSourcesReload((value) => value + 1),
              },
              t('retry'),
            ),
          )
        }
        if (searchSources.length === 0) {
          return h(
            'div',
            { className: 'dsh-mb-import-hint' },
            h('p', { className: 'dsh-mb-hint' }, t('importNoSources')),
          )
        }
        return h(
          'div',
          { className: 'dsh-mb-import-panel' },
          h(
            'div',
            { className: 'dsh-mb-field' },
            h('label', { className: 'dsh-mb-label', htmlFor: sourceSelectId }, t('importSourcesLabel')),
            h(
              'select',
              {
                id: sourceSelectId,
                className: 'dsh-mb-input',
                value: sourceId,
                onChange: (event) => {
                  setSourceId(event.currentTarget.value)
                  setFormError('')
                },
              },
              searchSources.map((row) =>
                h('option', { key: row.id, value: row.id }, stringOr(row.label, row.id)),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-field' },
            h('label', { className: 'dsh-mb-label', htmlFor: queryId }, t('importDiscoverQuery')),
            h('input', {
              id: queryId,
              className: 'dsh-mb-input',
              type: 'text',
              value: query,
              maxLength: MAX_IMPORT_QUERY_LENGTH,
              placeholder: t('importDiscoverQueryPlaceholder'),
              autoComplete: 'off',
              spellCheck: false,
              onChange: (event) => {
                setQuery(event.currentTarget.value)
                setFormError('')
              },
              onKeyDown: (event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                void onSubmit()
              },
            }),
          ),
          h(
            'div',
            { className: 'dsh-mb-import-row' },
            supportedPlatforms.length > 0
              ? h(
                  'div',
                  { className: 'dsh-mb-field' },
                  h('label', { className: 'dsh-mb-label', htmlFor: platformId }, t('importDiscoverPlatform')),
                  h(
                    'select',
                    {
                      id: platformId,
                      className: 'dsh-mb-input',
                      value: platform,
                      onChange: (event) => setPlatform(event.currentTarget.value),
                    },
                    supportedPlatforms.map((value) =>
                      h(
                        'option',
                        { key: value, value },
                        value === 'web' ? t('importPlatformWeb') : t('importPlatformIos'),
                      ),
                    ),
                  ),
                )
              : null,
            h(
              'div',
              { className: 'dsh-mb-field dsh-mb-import-limit' },
              h('label', { className: 'dsh-mb-label', htmlFor: limitId }, t('importDiscoverLimit')),
              h('input', {
                id: limitId,
                className: 'dsh-mb-input',
                type: 'number',
                inputMode: 'numeric',
                min: 1,
                max: MAX_DISCOVER_LIMIT,
                step: 1,
                value: limit,
                onChange: (event) => {
                  setLimit(event.currentTarget.value)
                  setFormError('')
                },
              }),
            ),
          ),
          mobbinUnavailable
            ? h(
                'div',
                { className: 'dsh-mb-import-hint' },
                h('p', { className: 'dsh-mb-hint' }, t('importMobbinUnavailable', { path: configPath })),
              )
            : null,
        )
      }

      const renderResult = () => {
        if (result === null) return null
        const shown = result.failures.slice(0, MAX_IMPORT_FAILURES_SHOWN)
        return h(
          'div',
          { className: 'dsh-mb-import-summary', role: 'status' },
          h('span', { className: 'dsh-mb-label' }, t('importResultsTitle')),
          h(
            'div',
            { className: 'dsh-mb-import-counts' },
            h(
              'span',
              { className: 'dsh-mb-meta-pill dsh-mb-import-count--added' },
              t('importAddedCount', { count: result.imported }),
            ),
            h(
              'span',
              { className: 'dsh-mb-meta-pill dsh-mb-import-count--duplicates' },
              t('importDuplicateCount', { count: result.duplicates }),
            ),
            h(
              'span',
              { className: 'dsh-mb-meta-pill dsh-mb-import-count--failed' },
              t('importFailedCount', { count: result.failures.length }),
            ),
          ),
          result.failures.length === 0
            ? h('p', { className: 'dsh-mb-hint' }, t('importNoFailures'))
            : h(
                'ul',
                { className: 'dsh-mb-import-failures' },
                shown.map((failure, index) =>
                  h(
                    'li',
                    { key: index, className: 'dsh-mb-import-failure' },
                    importFailureText(t, failure),
                  ),
                ),
              ),
          result.failures.length > shown.length
            ? h(
                'p',
                { className: 'dsh-mb-hint' },
                t('importMoreFailures', { count: result.failures.length - shown.length }),
              )
            : null,
          h(
            'div',
            { className: 'dsh-mb-import-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-btn',
                disabled: copying,
                title: workflow === '' ? t('importWorkflowUnavailable') : t('importCopyWorkflow'),
                'aria-label': t('importCopyWorkflow'),
                onClick: () => {
                  void onCopyWorkflow()
                },
              },
              h(IconCopy, { size: 13 }),
              copying ? t('importCopyingWorkflow') : t('importCopyWorkflow'),
            ),
            copyStatus !== '' ? h('span', { className: 'dsh-mb-saved', role: 'status' }, copyStatus) : null,
          ),
        )
      }

      const renderTagField = () =>
        h(
          'div',
          { className: 'dsh-mb-field' },
          h('span', { className: 'dsh-mb-label', id: tagsId }, t('tags')),
          tags.length > 0
            ? h(
                'div',
                { className: 'dsh-mb-tag-editor' },
                tags.map((tag) =>
                  h(
                    'span',
                    { key: tag, className: 'dsh-mb-tag-chip' },
                    h('span', null, tag),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-mb-tag-remove',
                        'aria-label': t('tagRemove', { tag }),
                        title: t('tagRemove', { tag }),
                        onClick: () => removeTag(tag),
                      },
                      h(IconClose, { size: 9 }),
                    ),
                  ),
                ),
              )
            : null,
          h(
            'div',
            { className: 'dsh-mb-tag-add' },
            h('input', {
              className: 'dsh-mb-input',
              type: 'text',
              value: tagInput,
              maxLength: MAX_TAG_LENGTH,
              list: TAG_SUGGESTIONS_ID,
              placeholder: t('tagPlaceholder'),
              'aria-labelledby': tagsId,
              'aria-describedby': tagError === '' ? undefined : tagErrorId,
              'aria-invalid': tagError === '' ? undefined : 'true',
              onChange: (event) => {
                setTagInput(event.currentTarget.value)
                setTagError('')
              },
              onKeyDown: (event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                addTag()
              },
            }),
            h('button', { type: 'button', className: 'dsh-mb-btn', onClick: addTag }, t('addTag')),
          ),
          tagError !== '' ? h('span', { className: 'dsh-mb-dirty', id: tagErrorId, role: 'alert' }, tagError) : null,
        )

      const renderPin = () =>
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mb-switch',
            role: 'switch',
            'aria-checked': pinned ? 'true' : 'false',
            onClick: () => setPinned(!pinned),
          },
          h('span', { className: 'dsh-mb-switch-icon', 'aria-hidden': 'true' }, h(IconPin, { size: 13 })),
          h(
            'span',
            { className: 'dsh-mb-switch-text' },
            h('span', { className: 'dsh-mb-switch-title' }, t('importPin')),
            h('span', { className: 'dsh-mb-switch-hint' }, t('importPinHint')),
          ),
          h(
            'span',
            { className: 'dsh-mb-switch-track', 'aria-hidden': 'true' },
            h('span', { className: 'dsh-mb-switch-knob' }),
          ),
        )

      return h(
        'div',
        {
          className: 'dsh-mb-merge-overlay',
          onClick: (event) => {
            if (event.target === event.currentTarget) props.onClose()
          },
          onKeyDown,
        },
        h(
          'div',
          {
            ref: dialogRef,
            className: 'dsh-mb-merge-dialog dsh-mb-import-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': headingId,
          },
          h(
            'div',
            { className: 'dsh-mb-merge-head dsh-mb-import-head' },
            h('span', { className: 'dsh-mb-import-badge', 'aria-hidden': 'true' }, h(IconLink, { size: 18 })),
            h(
              'div',
              { className: 'dsh-mb-import-heading' },
              h('h2', { id: headingId, className: 'dsh-mb-merge-title' }, t('importTitle')),
              h('p', { className: 'dsh-mb-import-subtitle' }, t('importSubtitle')),
            ),
            h(
              'button',
              {
                ref: closeRef,
                type: 'button',
                className: 'dsh-mb-btn dsh-mb-btn--icon',
                'aria-label': t('importClose'),
                title: t('importClose'),
                onClick: props.onClose,
              },
              h(IconClose, { size: 12 }),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-merge-body' },
            h(
              'div',
              { className: 'dsh-mb-import-modes', role: 'group', 'aria-label': t('importModeLabel') },
              modeButton('link', t('importTabLink'), IconLink),
              modeButton('discover', t('importTabDiscover'), IconSparkle),
            ),
            mode === 'link' ? renderLinkForm() : renderDiscoverForm(),
            renderTagField(),
            renderPin(),
            formError !== ''
              ? h('p', { className: 'dsh-mb-merge-error', role: 'alert' }, formError)
              : null,
            renderResult(),
          ),
          h(
            'div',
            { className: 'dsh-mb-import-foot' },
            h(
              'p',
              { className: 'dsh-mb-import-status' },
              mode === 'link' ? t('importLinkHint') : t('importDiscoverHint'),
            ),
            h(
              'div',
              { className: 'dsh-mb-merge-actions' },
              h('button', { type: 'button', className: 'dsh-mb-btn', onClick: props.onClose }, t('importDone')),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--primary',
                  disabled: busy,
                  'aria-busy': busy ? 'true' : undefined,
                  onClick: () => {
                    void onSubmit()
                  },
                },
                busy
                  ? t('importSubmitting')
                  : mode === 'link'
                    ? t('importSubmitLinks')
                    : t('importSubmitDiscover'),
              ),
            ),
          ),
        ),
      )
    }

    // ---------------------------------------------------------------------------
    // Panel page
    // ---------------------------------------------------------------------------

    /**
     * One gallery card. Memoized: page-level closures arrive through the stable
     * `actions` ref, so typing in search or an upload toast does not re-render
     * every card — only cards whose image, selection, drag or confirm state changed.
     */
    const GalleryCard = memo(function GalleryCard(props) {
      const { image, t, selected, confirming, dragging, dropEdge, canReorder, mutating, actions } = props
      const call = (name, ...args) => actions.current[name](...args)
      return h(
        'li',
        {
          key: image.id,
          className: 'dsh-mb-card',
          'data-selected': selected ? 'true' : 'false',
          'data-dragging': dragging ? 'true' : 'false',
          'data-drop': dropEdge === null ? undefined : dropEdge,
          draggable: canReorder,
          onDragStart: canReorder ? (event) => call('onCardDragStart', event, image) : undefined,
          onDragOver: canReorder ? (event) => call('onCardDragOver', event, image) : undefined,
          onDrop: canReorder ? (event) => call('onCardDrop', event, image) : undefined,
          onDragEnd: () => call('onCardDragEnd'),
        },
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mb-thumb-btn',
            'aria-pressed': selected ? 'true' : 'false',
            'aria-label': t('selectImage', { name: image.name }),
            'aria-keyshortcuts': canReorder ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined,
            ref: (node) => {
              if (node !== null && pendingCardFocusId === image.id) {
                pendingCardFocusId = null
                node.focus()
              }
            },
            onKeyDown: (event) => {
              if (event.altKey !== true || event.ctrlKey === true || event.metaKey === true) return
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              event.stopPropagation()
              void call('moveCardByOffset', image.id, event.key === 'ArrowLeft' ? -1 : 1)
            },
            onClick: (event) => {
              // Remember the selection on the first click of a possible
              // double-click so opening the lightbox can leave it untouched.
              if (event.detail === 1) {
                const current = getSnapshot()
                actions.current.clickSelectionRef.current = {
                  selectedId: current.selectedId,
                  selectedIds: current.selectedIds.slice(),
                  selectionAnchorId: current.selectionAnchorId,
                  pendingSelectId: current.pendingSelectId,
                }
              }
              call('onCardSelect', event, image)
            },
            onDoubleClick: (event) => {
              event.preventDefault()
              event.stopPropagation()
              const restore = actions.current.clickSelectionRef.current
              actions.current.clickSelectionRef.current = null
              if (restore !== null) {
                // Previewing must not select the card or open its details.
                setState({
                  selectedId: restore.selectedId,
                  selectedIds: restore.selectedIds,
                  selectionAnchorId: restore.selectionAnchorId,
                  pendingSelectId: restore.pendingSelectId,
                })
              }
              call('openLightbox', image, event.currentTarget)
            },
          },
          h(Thumb, { image, alt: image.name, lazy: true }),
        ),
        image.pinned
          ? h('span', { className: 'dsh-mb-pin-badge' }, h(IconPin, { size: 10 }), t('pinnedBadge'))
          : null,
        h(
          'div',
          { className: 'dsh-mb-card-actions', 'aria-hidden': 'true' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--icon',
              tabIndex: -1,
              title: t('lightboxOpenLabel', { name: image.name }),
              'aria-label': t('lightboxOpenLabel', { name: image.name }),
              'aria-haspopup': 'dialog',
              onClick: (event) => {
                // Expanding previews the image without changing the selection.
                event.stopPropagation()
                call('openLightbox', image, event.currentTarget)
              },
            },
            h(IconExpand, { size: 13 }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--icon',
              tabIndex: -1,
              title: t(image.pinned ? 'unpinName' : 'pinName', { name: image.name }),
              'aria-label': t(image.pinned ? 'unpinName' : 'pinName', { name: image.name }),
              disabled: mutating,
              onClick: () => {
                void setPinned(image, !image.pinned)
              },
            },
            image.pinned ? h(IconPinOff, { size: 13 }) : h(IconPin, { size: 13 }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--icon',
              tabIndex: -1,
              title: t('replaceLabel', { name: image.name }),
              'aria-label': t('replaceLabel', { name: image.name }),
              disabled: mutating,
              onClick: () => call('requestReplace', image),
            },
            h(IconSwap, { size: 13 }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--icon dsh-mb-btn--danger',
              tabIndex: -1,
              title: t('removeName', { name: image.name }),
              'aria-label': t('removeName', { name: image.name }),
              disabled: mutating,
              onClick: () => call('setConfirmRemoveId', image.id),
            },
            h(IconTrash, { size: 13 }),
          ),
        ),
        h(
          'div',
          { className: 'dsh-mb-card-meta' },
          h(
            'div',
            { className: 'dsh-mb-card-name-row' },
            selected
              ? h('span', { className: 'dsh-mb-card-check', 'aria-hidden': 'true' }, h(IconCheck, { size: 10 }))
              : null,
            h('span', { className: 'dsh-mb-card-name', title: image.name }, image.name),
          ),
          h(
            'div',
            { className: 'dsh-mb-tags' },
            image.tags.slice(0, 2).map((tag) => h('span', { key: tag, className: 'dsh-mb-tag' }, tag)),
            image.tags.length > 2 ? h('span', { className: 'dsh-mb-tag' }, `+${image.tags.length - 2}`) : null,
          ),
        ),
        confirming
          ? h(
              'div',
              { className: 'dsh-mb-confirm', role: 'group', 'aria-label': t('confirmRemoveQuestion') },
              h('span', { className: 'dsh-mb-hint' }, t('confirmRemoveQuestion')),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--danger',
                  autoFocus: true,
                  disabled: mutating,
                  onClick: () => {
                    void call('onRemove', image)
                  },
                },
                t('confirm'),
              ),
              h(
                'button',
                { type: 'button', className: 'dsh-mb-btn', onClick: () => call('setConfirmRemoveId', null) },
                t('cancel'),
              ),
            )
          : null,
      )
      })

    /**
     * Full-size preview dialog. Owns its focus (close button on open, Tab trap),
     * Esc / arrow keys and its image URL; the page passes the open image, the
     * list to step through, and callbacks.
     */
    function Lightbox(props) {
      const { image, list, t, mutating, onClose, onNavigate, onEditDetails } = props
      const dialogRef = useRef(null)
      const closeRef = useRef(null)
      const { src: url, onError: onImageError } = useImageSource(image)

      useEffect(() => {
        const closeButton = closeRef.current
        if (closeButton !== null) closeButton.focus()
      }, [])

      // Esc must also close the preview when focus escaped the dialog (for
      // example after a disabled control moved it to <body>); the overlay
      // handler covers the focused-inside case. The latest close callback sits
      // in a ref, so the listener is installed once per opening.
      const onCloseRef = useRef(onClose)
      onCloseRef.current = onClose
      useEffect(() => {
        const onDocumentKeyDown = (event) => {
          if (event === null || event === undefined || event.key !== 'Escape') return
          if (event.defaultPrevented) return
          event.preventDefault()
          onCloseRef.current()
        }
        document.addEventListener('keydown', onDocumentKeyDown)
        return () => document.removeEventListener('keydown', onDocumentKeyDown)
      }, [])

      // Prev/next walk the current tag + search filtered order and wrap.
      const stepLightbox = (delta) => {
        if (list.length < 2) return
        const index = list.findIndex((entry) => entry.id === image.id)
        if (index === -1) return
        const nextIndex = (index + delta + list.length) % list.length
        onNavigate(list[nextIndex].id)
      }

      const onLightboxKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose()
          return
        }
        if (event.key === 'ArrowLeft') {
          event.preventDefault()
          event.stopPropagation()
          stepLightbox(-1)
          return
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          event.stopPropagation()
          stepLightbox(1)
          return
        }
        if (event.key !== 'Tab') return
        const dialog = dialogRef.current
        if (dialog === null) return
        const focusable = []
        dialog.querySelectorAll(LIGHTBOX_FOCUSABLE).forEach((node) => {
          if (node.getClientRects().length > 0) focusable.push(node)
        })
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const active = document.activeElement
        if (event.shiftKey) {
          if (active === first || !dialog.contains(active)) {
            event.preventDefault()
            last.focus()
          }
          return
        }
        if (active === last || !dialog.contains(active)) {
          event.preventDefault()
          first.focus()
        }
      }

      const headingId = 'dsh-mb-lightbox-title'
      const multi = list.length > 1
      const position = list.findIndex((entry) => entry.id === image.id)
      return h(
        'div',
        {
          className: 'dsh-mb-lightbox',
          onClick: (event) => {
            if (event.target === event.currentTarget) onClose()
          },
          onKeyDown: onLightboxKeyDown,
        },
        h(
          'div',
          {
            ref: dialogRef,
            className: 'dsh-mb-lightbox-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': headingId,
          },
          h(
            'div',
            { className: 'dsh-mb-lightbox-head' },
            h(
              'h2',
              { id: headingId, className: 'dsh-mb-lightbox-title' },
              h('span', { className: 'dsh-mb-visually-hidden' }, `${t('lightboxTitle')} `),
              image.name,
              multi ? h('span', { className: 'dsh-mb-lightbox-counter' }, `${position + 1} / ${list.length}`) : null,
            ),
            h(
              'div',
              { className: 'dsh-mb-lightbox-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--small',
                  disabled: mutating,
                  title: t('editDetails'),
                  onClick: () => {
                    onEditDetails(image.id)
                  },
                },
                h(IconPencil, { size: 12 }),
                h('span', { className: 'dsh-mb-btn-text' }, t('editDetails')),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--small',
                  disabled: mutating,
                  title: t(image.pinned ? 'unpinName' : 'pinName', { name: image.name }),
                  'aria-label': t(image.pinned ? 'unpinName' : 'pinName', { name: image.name }),
                  'aria-pressed': image.pinned ? 'true' : 'false',
                  onClick: () => {
                    void setPinned(image, !image.pinned)
                  },
                },
                image.pinned ? h(IconPinOff, { size: 12 }) : h(IconPin, { size: 12 }),
                h('span', { className: 'dsh-mb-btn-text' }, image.pinned ? t('unpin') : t('pin')),
              ),
            ),
            h(
              'button',
              {
                ref: closeRef,
                type: 'button',
                className: 'dsh-mb-btn dsh-mb-btn--icon',
                'aria-label': t('lightboxClose'),
                title: t('lightboxClose'),
                onClick: onClose,
              },
              h(IconClose, { size: 13 }),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-lightbox-figure' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-btn dsh-mb-btn--icon dsh-mb-lightbox-nav dsh-mb-lightbox-prev',
                'aria-label': t('lightboxPrev'),
                title: t('lightboxPrev'),
                disabled: !multi,
                onClick: () => stepLightbox(-1),
              },
              h(IconChevron, { size: 16, direction: 'left' }),
            ),
            url === ''
              ? h(
                  'span',
                  { className: 'dsh-mb-thumb-placeholder', 'aria-hidden': 'true' },
                  h(IconImage, { size: 18 }),
                )
              : h('img', {
                  className: 'dsh-mb-lightbox-image',
                  src: url,
                  alt: t('previewAlt', { name: image.name }),
                  decoding: 'async',
                  draggable: 'false',
                  onError: onImageError,
                }),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-btn dsh-mb-btn--icon dsh-mb-lightbox-nav dsh-mb-lightbox-next',
                'aria-label': t('lightboxNext'),
                title: t('lightboxNext'),
                disabled: !multi,
                onClick: () => stepLightbox(1),
              },
              h(IconChevron, { size: 16, direction: 'right' }),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-lightbox-body' },
            image.tags.length === 0
              ? null
              : h(
                  'div',
                  { className: 'dsh-mb-lightbox-field' },
                  h('span', { className: 'dsh-mb-label' }, t('lightboxTags')),
                  h(
                    'div',
                    { className: 'dsh-mb-tags' },
                    image.tags.map((tag) => h('span', { key: tag, className: 'dsh-mb-tag' }, tag)),
                  ),
                ),
            image.notes.trim() === ''
              ? null
              : h(
                  'div',
                  { className: 'dsh-mb-lightbox-field' },
                  h('span', { className: 'dsh-mb-label' }, t('lightboxNotes')),
                  h('p', { className: 'dsh-mb-lightbox-notes' }, image.notes),
                ),
            image.sourceUrl === ''
              ? null
              : h(
                  'div',
                  { className: 'dsh-mb-lightbox-field' },
                  h('span', { className: 'dsh-mb-label' }, t('lightboxSource')),
                  h(
                    'a',
                    {
                      className: 'dsh-mb-link',
                      href: image.sourceUrl,
                      target: '_blank',
                      rel: 'noreferrer noopener',
                    },
                    image.sourceUrl,
                  ),
                ),
          ),
          h('p', { className: 'dsh-mb-lightbox-hint' }, t('lightboxHint')),
        ),
      )
    }

    /**
     * Floating toolbar for a multi-selection (2+ images): pin, unpin, add a
     * tag, delete with confirmation, invert, clear. Owns its tag input, tag
     * error and delete confirmation, so they reset whenever the bar unmounts
     * (the selection drops below two). `visibleIds` is the filtered gallery
     * order that "invert" works over.
     */
    function BulkBar(props) {
      const { count, mutating, visibleIds, t } = props
      const [bulkTag, setBulkTag] = useState('')
      const [bulkTagError, setBulkTagError] = useState('')
      const [bulkConfirmRemove, setBulkConfirmRemove] = useState(false)

      const runBulk = async (patch) => {
        const current = getSnapshot()
        if (current.mutating || current.selectedIds.length === 0) return
        const ok = await bulkUpdate(patch)
        if (!ok) return
        setBulkTag('')
        setBulkTagError('')
        setBulkConfirmRemove(false)
      }

      const onAddBulkTag = () => {
        const raw = bulkTag.trim()
        if (raw === '') {
          setBulkTagError(t('tagEmpty'))
          return
        }
        if (raw.length > MAX_TAG_LENGTH) {
          setBulkTagError(t('tagTooLong'))
          return
        }
        setBulkTagError('')
        void runBulk({ addTags: [raw] })
      }

      const onClearSelection = () => {
        setBulkConfirmRemove(false)
        setBulkTag('')
        setBulkTagError('')
        clearSelection()
      }

      return h(
        'div',
        { className: 'dsh-mb-bulk', role: 'toolbar', 'aria-label': t('selectionToolbar') },
        h('span', { className: 'dsh-mb-bulk-count', role: 'status' }, t('selectionCount', { count })),
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mb-bulk-btn',
            disabled: mutating,
            'aria-label': t('bulkPinLabel'),
            title: t('bulkPinLabel'),
            onClick: () => {
              void runBulk({ pinned: true })
            },
          },
          h(IconPin, { size: 14 }),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mb-bulk-btn',
            disabled: mutating,
            'aria-label': t('bulkUnpinLabel'),
            title: t('bulkUnpinLabel'),
            onClick: () => {
              void runBulk({ pinned: false })
            },
          },
          h(IconPinOff, { size: 14 }),
        ),
        h(
          'div',
          { className: 'dsh-mb-bulk-tag' },
          h('input', {
            className: 'dsh-mb-input',
            type: 'text',
            value: bulkTag,
            maxLength: MAX_TAG_LENGTH,
            list: TAG_SUGGESTIONS_ID,
            placeholder: t('bulkTagPlaceholder'),
            'aria-label': t('bulkAddTagLabel'),
            'aria-describedby': bulkTagError === '' ? undefined : 'dsh-mb-bulk-tag-error',
            'aria-invalid': bulkTagError === '' ? undefined : 'true',
            onChange: (event) => {
              setBulkTag(event.currentTarget.value)
              setBulkTagError('')
            },
            onKeyDown: (event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              onAddBulkTag()
            },
          }),
          h(
            'button',
            { type: 'button', className: 'dsh-mb-btn dsh-mb-btn--small', disabled: mutating, onClick: onAddBulkTag },
            h(IconPlus, { size: 11 }),
            t('addTag'),
          ),
        ),
        bulkConfirmRemove
          ? h(
              React.Fragment,
              null,
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--small dsh-mb-btn--danger',
                  autoFocus: true,
                  disabled: mutating,
                  onClick: () => {
                    void runBulk({ delete: true })
                  },
                },
                t('confirm'),
              ),
              h(
                'button',
                { type: 'button', className: 'dsh-mb-btn dsh-mb-btn--small', onClick: () => setBulkConfirmRemove(false) },
                t('cancel'),
              ),
            )
          : h(
              'button',
              {
                type: 'button',
                className: 'dsh-mb-bulk-btn dsh-mb-bulk-btn--danger',
                disabled: mutating,
                'aria-label': t('bulkRemoveLabel'),
                title: t('bulkRemoveLabel'),
                onClick: () => setBulkConfirmRemove(true),
              },
              h(IconTrash, { size: 14 }),
            ),
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mb-bulk-btn',
            disabled: mutating,
            'aria-label': t('bulkInvertLabel'),
            title: t('bulkInvertLabel'),
            onClick: () => {
              setStatus(msg('selectionInverted', { count: invertSelectedImages(visibleIds) }))
            },
          },
          h(IconSwap, { size: 14 }),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mb-bulk-btn',
            'aria-label': t('clearSelection'),
            title: t('clearSelection'),
            onClick: onClearSelection,
          },
          h(IconClose, { size: 13 }),
        ),
        bulkConfirmRemove
          ? h(
              'p',
              { className: 'dsh-mb-bulk-error', role: 'alert' },
              t('bulkConfirmQuestion', { count }),
            )
          : null,
        bulkTagError !== ''
          ? h('p', { className: 'dsh-mb-bulk-error', id: 'dsh-mb-bulk-tag-error', role: 'alert' }, bulkTagError)
          : null,
        h('p', { className: 'dsh-mb-bulk-hint' }, t('selectionHint')),
      )
    }

    function MoodboardPage(props) {
      const t = getTranslator(props)
      const state = useSyncExternalStore(subscribe, getSnapshot)
      const [dragActive, setDragActive] = useState(false)
      const [copying, setCopying] = useState(false)
      const [pasting, setPasting] = useState(false)
      const [renderLimit, setRenderLimit] = useState(GALLERY_PAGE_SIZE)
      const [confirmRemoveId, setConfirmRemoveId] = useState(null)
      const [reorderDragId, setReorderDragId] = useState(null)
      const [reorderOver, setReorderOver] = useState(null)
      const [lightboxId, setLightboxId] = useState(null)
      const [mergeOpen, setMergeOpen] = useState(false)
      const [helpOpen, setHelpOpen] = useState(false)
      const [importOpen, setImportOpen] = useState(false)
      const dragDepth = useRef(0)
      const fileInputRef = useRef(null)
      const replaceInputRef = useRef(null)
      const replaceTargetRef = useRef(null)
      const discardRef = useRef(null)
      const searchInputRef = useRef(null)
      const lightboxOpenerRef = useRef(null)
      const lightboxIdRef = useRef(null)
      const mergeOpenRef = useRef(false)
      const mergeOpenerRef = useRef(null)
      const clickSelectionRef = useRef(null)
      const helpOpenRef = useRef(false)
      const reorderDragIdRef = useRef(null)
      const helpOpenerRef = useRef(null)
      const importOpenerRef = useRef(null)
      const importOpenRef = useRef(false)
      const visibleIdsRef = useRef([])
      const cardActionsRef = useRef(null)
      mergeOpenRef.current = mergeOpen
      helpOpenRef.current = helpOpen
      importOpenRef.current = importOpen
      reorderDragIdRef.current = reorderDragId

      useEffect(() => {
        ensureLoaded()
        // Opening the panel is a good moment to pick up writes made while it was
        // closed (for example references the agent just added).
        void pullBoardRevision()
        // While mounted, the revision poll runs at its full cadence.
        return trackPageMount()
      }, [])

      // A new filter, search term or image count starts the gallery at one page.
      useEffect(() => {
        setRenderLimit(GALLERY_PAGE_SIZE)
      }, [state.searchQuery, state.tagFilter, state.board === null ? 0 : state.board.images.length])

      // '?' opens the shortcut list and '/' focuses the gallery search; both
      // stay inert while a field, dialog or the lightbox owns the keyboard.
      useEffect(() => {
        if (helpOpen) return undefined
        const onKey = (event) => {
          if (event === null || event === undefined || event.defaultPrevented) return
          if (event.metaKey === true || event.ctrlKey === true || event.altKey === true) return
          if (mergeOpenRef.current || importOpenRef.current || lightboxIdRef.current !== null) return
          if (isEditableTarget(event.target)) return
          if (event.key === '?') {
            event.preventDefault()
            const opener = document.activeElement
            helpOpenerRef.current = opener === undefined ? null : opener
            setHelpOpen(true)
            return
          }
          if (event.key === '/') {
            event.preventDefault()
            const input = searchInputRef.current
            if (input !== null) input.focus()
          }
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [helpOpen])

      // Clipboard paste and the Esc selection shortcut are page-level: they only
      // listen while the Moodboard page is mounted, and never steal keys from a
      // focused field (name/notes/tag inputs, the composer editor, search).
      useEffect(() => {
        const onPaste = (event) => {
          if (event === null || event === undefined) return
          // The tag manager / shortcuts dialogs own the page while open.
          if (mergeOpenRef.current || importOpenRef.current || helpOpenRef.current) return
          const clipboard = event.clipboardData
          if (clipboard === null || clipboard === undefined) return
          if (isEditableTarget(event.target)) return
          const files = clipboardImageFiles(clipboard)
          if (files.length === 0) return
          event.preventDefault()
          void uploadFiles(files)
        }
        const onKeyDown = (event) => {
          if (event === null || event === undefined) return
          if (event.defaultPrevented) return
          const modified = event.metaKey === true || event.ctrlKey === true
          if (modified && event.altKey !== true && (event.key === 'a' || event.key === 'A')) {
            if (mergeOpenRef.current || importOpenRef.current || helpOpenRef.current) return
            if (lightboxIdRef.current !== null) return
            if (isEditableTarget(event.target)) return
            if (getSnapshot().pendingSelectId !== undefined) return
            const ids = visibleIdsRef.current
            if (!Array.isArray(ids) || ids.length === 0) return
            event.preventDefault()
            if (event.shiftKey === true) {
              setStatus(msg('selectionInverted', { count: invertSelectedImages(ids) }))
            } else {
              setStatus(msg('selectionAll', { count: selectAllImages(ids) }))
            }
            return
          }
          if (event.key !== 'Escape') return
          if (reorderDragIdRef.current !== null) {
            event.preventDefault()
            setReorderDragId(null)
            setReorderOver(null)
            setStatus(msg('reorderCancelled'))
            return
          }
          // Dialog overlays own Esc while they are open (their handlers close them).
          if (mergeOpenRef.current || importOpenRef.current || helpOpenRef.current) return
          // The lightbox owns Esc while it is open (its own handler closes it).
          if (lightboxIdRef.current !== null) return
          if (isEditableTarget(event.target)) return
          const current = getSnapshot()
          if (current.pendingSelectId !== undefined) {
            event.preventDefault()
            cancelPendingSelect()
            return
          }
          if (current.selectedIds.length === 0 && current.selectedId === null) return
          event.preventDefault()
          clearSelection()
          setStatus(msg('selectionCleared'))
        }
        document.addEventListener('paste', onPaste)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('paste', onPaste)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [])

      // Upload confirmations are transient: successful rows disappear after a
      // beat, while failures stay put until the user dismisses them.
      useEffect(() => {
        if (state.uploads.length === 0) return undefined
        if (state.uploads.some((entry) => entry.state !== 'done')) return undefined
        const timer = setTimeout(clearUploads, 4200)
        return () => clearTimeout(timer)
      }, [state.uploads])

      useEffect(() => {
        if (state.pendingSelectId !== undefined && discardRef.current !== null) discardRef.current.focus()
      }, [state.pendingSelectId])

      useEffect(() => {
        if (confirmRemoveId === null) return
        const board = state.board
        if (board === null || !board.images.some((image) => image.id === confirmRemoveId)) setConfirmRemoveId(null)
      }, [state.board, confirmRemoveId])

      const board = state.board
      const images = board === null ? [] : board.images
      // One shared suggestion list feeds both tag inputs; free text stays valid.
      const tagSuggestions = useMemo(
        () => (board === null ? [] : board.allTags.slice().sort((left, right) => left.localeCompare(right))),
        [board],
      )
      const pinnedImages = useMemo(() => images.filter((image) => image.pinned), [images])
      const selectedImage =
        state.selectedId === null ? null : images.find((image) => image.id === state.selectedId) || null
      // Search is trimmed and lower-cased only for matching; the raw text stays
      // in the store so multi-word queries can be typed.
      const searchNeedle = state.searchQuery.trim().toLowerCase()
      const filtered = useMemo(() => {
        const tagNeedle = state.tagFilter.toLowerCase()
        return images.filter((image) => {
          if (tagNeedle !== '' && !image.tags.some((tag) => tag.toLowerCase() === tagNeedle)) return false
          return matchesSearch(image, searchNeedle)
        })
      }, [images, state.tagFilter, searchNeedle])
      visibleIdsRef.current = useMemo(() => filtered.map((image) => image.id), [filtered])
      const selectedIdSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds])
      const lightboxImage = lightboxId === null ? null : images.find((image) => image.id === lightboxId) || null
      // Navigate the visible order; an image hidden by a changed filter still
      // falls back to the full gallery rather than trapping the lightbox.
      const lightboxList =
        lightboxImage === null
          ? []
          : filtered.some((entry) => entry.id === lightboxImage.id)
            ? filtered
            : images

      function hasFileDrag(event) {
        const transfer = event.dataTransfer
        if (transfer === null || transfer === undefined) return false
        const types = transfer.types
        if (types === null || types === undefined) return false
        try {
          for (let index = 0; index < types.length; index += 1) {
            if (types[index] === 'Files') return true
          }
        } catch (error) {
          return false
        }
        return false
      }

      function hasInternalDrag(event) {
        const transfer = event === null || event === undefined ? undefined : event.dataTransfer
        if (transfer === null || transfer === undefined) return false
        const types = transfer.types
        if (types === null || types === undefined) return false
        try {
          for (let index = 0; index < types.length; index += 1) {
            if (types[index] === DRAG_ID_TYPE) return true
          }
        } catch (error) {
          return false
        }
        return false
      }

      // Manual order needs a stable, filter-free list: reordering while a tag
      // filter or search hides cards would silently move unseen images.
      const canReorder =
        state.tagFilter === '' &&
        searchNeedle === '' &&
        filtered.length === images.length &&
        images.length > 1 &&
        !state.mutating

      // The lightbox is page-local and tracks only an id, so opening it keeps
      // the multi-selection and the details target untouched.
      // The Lightbox focuses its own close button when it opens; the page only
      // returns focus to the opener when it closes.
      useEffect(() => {
        const wasOpen = lightboxIdRef.current !== null
        lightboxIdRef.current = lightboxId
        if (lightboxId !== null) return
        if (!wasOpen) return
        const opener = lightboxOpenerRef.current
        lightboxOpenerRef.current = null
        if (opener !== null && opener.isConnected === true) opener.focus()
      }, [lightboxId])

      // A refresh, a removal or a bulk delete can make the open image vanish.
      useEffect(() => {
        if (lightboxId === null || state.board === null) return
        if (!state.board.images.some((image) => image.id === lightboxId)) setLightboxId(null)
      }, [state.board, lightboxId])

      const openLightbox = (image, opener) => {
        lightboxOpenerRef.current = opener === undefined || opener === null ? null : opener
        setLightboxId(image.id)
      }

      const closeLightbox = () => {
        setLightboxId(null)
      }

      const openTagManager = (opener) => {
        mergeOpenerRef.current = opener === undefined || opener === null ? null : opener
        setMergeOpen(true)
      }

      const closeTagManager = () => {
        setMergeOpen(false)
      }


      /** Read the dragged image id from the internal drag payload. */
      const readDraggedId = (event, fallback) => {
        let draggedId = fallback === undefined ? null : fallback
        const transfer = event.dataTransfer
        if (transfer !== null && transfer !== undefined) {
          try {
            const data = transfer.getData(DRAG_ID_TYPE)
            if (typeof data === 'string' && data !== '') draggedId = data
          } catch (error) {
            // Fall back to the drag-start id kept in state.
          }
        }
        return draggedId
      }

      const onCardDragStart = (event, image) => {
        if (!canReorder) {
          event.preventDefault()
          return
        }
        const transfer = event.dataTransfer
        if (transfer !== null && transfer !== undefined) {
          try {
            transfer.setData(DRAG_ID_TYPE, image.id)
            transfer.setData('text/plain', image.id)
            transfer.effectAllowed = 'move'
          } catch (error) {
            // Some sources disallow custom types; the local id still reorders.
          }
        }
        setReorderDragId(image.id)
        setReorderOver(null)
        setDragActive(false)
      }

      const onCardDragOver = (event, image) => {
        if (!canReorder) return
        if (!hasInternalDrag(event) && reorderDragId === null) return
        event.preventDefault()
        event.stopPropagation()
        const transfer = event.dataTransfer
        if (transfer !== null && transfer !== undefined) transfer.dropEffect = 'move'
        let after = false
        try {
          const rect = event.currentTarget.getBoundingClientRect()
          after = event.clientY > rect.top + rect.height / 2
        } catch (error) {
          after = false
        }
        setReorderOver((previous) => {
          if (previous !== null && previous.id === image.id && previous.after === after) return previous
          return { id: image.id, after }
        })
      }

      const onCardDrop = (event, image) => {
        if (!canReorder) return
        if (!hasInternalDrag(event) && reorderDragId === null) return
        event.preventDefault()
        event.stopPropagation()
        const draggedId = readDraggedId(event, reorderDragId)
        const targetAfter = reorderOver !== null && reorderOver.id === image.id ? reorderOver.after : false
        setReorderDragId(null)
        setReorderOver(null)
        if (draggedId === null || draggedId === undefined || draggedId === image.id) return
        const ids = images.map((entry) => entry.id)
        if (ids.indexOf(draggedId) === -1 || ids.indexOf(image.id) === -1) return
        const without = ids.filter((id) => id !== draggedId)
        const targetIndex = without.indexOf(image.id)
        if (targetIndex === -1) return
        const insertIndex = Math.min(without.length, targetAfter ? targetIndex + 1 : targetIndex)
        const nextIds = without.slice(0, insertIndex).concat([draggedId], without.slice(insertIndex))
        void reorderImages(nextIds)
      }

      const onCardDragEnd = () => {
        setReorderDragId(null)
        setReorderOver(null)
      }

      const onEndDrop = (event) => {
        if (!canReorder) return
        if (!hasInternalDrag(event) && reorderDragId === null) return
        event.preventDefault()
        event.stopPropagation()
        const draggedId = readDraggedId(event, reorderDragId)
        setReorderDragId(null)
        setReorderOver(null)
        if (draggedId === null || draggedId === undefined) return
        const ids = images.map((image) => image.id).filter((id) => id !== draggedId)
        if (!ids.length && images.length <= 1) return
        ids.push(draggedId)
        void reorderImages(ids)
      }

      const onEndDragOver = (event) => {
        if (!canReorder) return
        if (!hasInternalDrag(event) && reorderDragId === null) return
        event.preventDefault()
        event.stopPropagation()
        const transfer = event.dataTransfer
        if (transfer !== null && transfer !== undefined) transfer.dropEffect = 'move'
      }

      const onDragEnter = (event) => {
        if (!hasFileDrag(event)) return
        event.preventDefault()
        dragDepth.current += 1
        setDragActive(true)
      }

      const onDragOver = (event) => {
        if (!hasFileDrag(event)) return
        event.preventDefault()
        if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.dropEffect = 'copy'
      }

      const onDragLeave = (event) => {
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0 || event.relatedTarget === null) {
          dragDepth.current = 0
          setDragActive(false)
        }
      }

      const onDrop = (event) => {
        // Prevent the browser from navigating to a dropped file even when the
        // transfer does not advertise the `Files` type.
        event.preventDefault()
        dragDepth.current = 0
        setDragActive(false)
        // A gallery card drag is an internal reorder, never a file upload.
        if (hasInternalDrag(event)) {
          setReorderDragId(null)
          setReorderOver(null)
          return
        }
        const transfer = event.dataTransfer
        if (transfer === null || transfer === undefined) return
        const files = transfer.files
        if (files !== null && files !== undefined && files.length > 0) void uploadFiles(files)
      }

      const openFilePicker = () => {
        const input = fileInputRef.current
        if (input !== null) input.click()
      }

      const onFileInputChange = (event) => {
        const input = event.currentTarget
        const selected = []
        try {
          if (input.files !== null && input.files !== undefined) {
            for (let index = 0; index < input.files.length; index += 1) selected.push(input.files[index])
          }
        } catch (error) {
          selected.length = 0
        }
        input.value = ''
        if (selected.length > 0) void uploadFiles(selected)
      }

      const onCopyBrief = async () => {
        if (copying) return
        setCopying(true)
        try {
          await copyBrief()
        } finally {
          setCopying(false)
        }
      }

      const requestReplace = (image) => {
        replaceTargetRef.current = image
        const input = replaceInputRef.current
        if (input !== null) input.click()
      }

      const onReplaceInputChange = (event) => {
        const input = event.currentTarget
        const files = input.files
        const file = files !== null && files !== undefined && files.length > 0 ? files[0] : null
        input.value = ''
        const target = replaceTargetRef.current
        replaceTargetRef.current = null
        if (file !== null && target !== null) void replaceImage(target, file)
      }

      const onRemove = async (image) => {
        setConfirmRemoveId(null)
        await removeImage(image)
      }

      const onPasteImage = async () => {
        if (pasting || state.uploading) return
        setPasting(true)
        try {
          let files = []
          try {
            files = await readClipboardImageFiles(t)
          } catch (error) {
            setState({
              error:
                errorCode(error) === 'paste-unsupported'
                  ? messageOf(error)
                  : msg('pasteFailed', { message: messageOf(error) }),
            })
            return
          }
          if (files.length === 0) {
            setState({ error: msg('pasteNoImage') })
            return
          }
          await uploadFiles(files)
        } finally {
          setPasting(false)
        }
      }

      const onCardSelect = (event, image) => {
        if (event.metaKey || event.ctrlKey) {
          toggleSelectedImage(image.id)
          return
        }
        if (event.shiftKey) {
          selectRangeTo(
            image.id,
            filtered.map((entry) => entry.id),
          )
          return
        }
        selectSingleImage(image.id)
      }

      /** Move one card by keyboard and keep focus on it after the refresh. */
      async function moveCardByOffset(imageId, offset) {
        if (!canReorder) {
          setStatus(msg(searchNeedle !== '' ? 'reorderSearchHint' : 'reorderFilteredHint'))
          return
        }
        const ids = images.map((image) => image.id)
        const index = ids.indexOf(imageId)
        const target = index + offset
        if (index === -1 || target < 0 || target >= ids.length) return
        ids.splice(index, 1)
        ids.splice(target, 0, imageId)
        pendingCardFocusId = imageId
        await reorderImages(ids)
      }

      // Latest page closures for the memoized cards: the ref object is stable, so
      // a card re-renders only when its own props change.
      cardActionsRef.current = {
        onCardDragStart,
        onCardDragOver,
        onCardDrop,
        onCardDragEnd,
        moveCardByOffset,
        onCardSelect,
        openLightbox,
        requestReplace,
        setConfirmRemoveId,
        onRemove,
        clickSelectionRef,
      }

      const renderCard = (image) =>
        h(GalleryCard, {
          key: image.id,
          image,
          t,
          selected: selectedIdSet.has(image.id),
          confirming: confirmRemoveId === image.id,
          dragging: reorderDragId === image.id,
          dropEdge:
            reorderOver !== null && reorderOver.id === image.id ? (reorderOver.after ? 'after' : 'before') : null,
          canReorder,
          mutating: state.mutating,
          actions: cardActionsRef,
        })

      const renderActiveStrip = () =>
        h(
          'section',
          { className: 'dsh-mb-hero', 'aria-label': t('activeGuide') },
          h(
            'div',
            { className: 'dsh-mb-hero-head' },
            h(
              'h2',
              { className: 'dsh-mb-hero-title' },
              h('span', { className: 'dsh-mb-hero-icon', 'aria-hidden': 'true' }, h(IconSparkle, { size: 14 })),
              t('activeGuide'),
            ),
            h(
              'span',
              { className: 'dsh-mb-hero-badge' },
              h(IconPin, { size: 10 }),
              pinnedCountText(t, pinnedImages.length),
            ),
            h('p', { className: 'dsh-mb-hero-hint' }, t('activeGuideHint')),
          ),
          pinnedImages.length === 0
            ? h('p', { className: 'dsh-mb-hero-empty' }, h(IconPin, { size: 14 }), t('activeGuideEmpty'))
            : h(
                'div',
                { className: 'dsh-mb-active' },
                pinnedImages.map((image) =>
                  h(
                    'div',
                    { key: image.id, className: 'dsh-mb-active-item' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-mb-active-thumb',
                        title: t('lightboxOpenLabel', { name: image.name }),
                        'aria-label': t('lightboxOpenLabel', { name: image.name }),
                        'aria-haspopup': 'dialog',
                        onClick: (event) => openLightbox(image, event.currentTarget),
                      },
                      h(Thumb, { image, alt: image.name }),
                    ),
                    h(
                      'div',
                      { className: 'dsh-mb-active-meta' },
                      h('span', { className: 'dsh-mb-active-name', title: image.name }, image.name),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-mb-btn dsh-mb-btn--icon dsh-mb-active-unpin',
                          title: t('unpinName', { name: image.name }),
                          'aria-label': t('unpinName', { name: image.name }),
                          disabled: state.mutating,
                          onClick: () => {
                            void setPinned(image, false)
                          },
                        },
                        h(IconPinOff, { size: 12 }),
                      ),
                    ),
                    image.tags.length > 0
                      ? h(
                          'div',
                          { className: 'dsh-mb-tags' },
                          image.tags
                            .slice(0, 2)
                            .map((tag) => h('span', { key: tag, className: 'dsh-mb-tag' }, tag)),
                        )
                      : null,
                  ),
                ),
              ),
        )

      const onClearSearch = () => {
        clearSearch()
        const input = searchInputRef.current
        if (input !== null) input.focus()
      }

      const renderGallery = () =>
        h(
          'section',
          { className: 'dsh-mb-section', 'aria-label': t('gallery') },
          h(
            'div',
            { className: 'dsh-mb-section-head' },
            h('h2', { className: 'dsh-mb-section-title' }, t('gallery')),
            h('span', { className: 'dsh-mb-section-count' }, imageCountText(t, filtered.length)),
            searchNeedle === ''
              ? null
              : h(
                  'span',
                  { className: 'dsh-mb-hint', role: 'status' },
                  t('searchResults', { shown: filtered.length, total: images.length }),
                ),
            images.length > 1
              ? h(
                  'span',
                  { className: 'dsh-mb-hint dsh-mb-reorder-hint' },
                  t(canReorder ? 'reorderHint' : searchNeedle === '' ? 'reorderFilteredHint' : 'reorderSearchHint'),
                )
              : null,
            h(
              'div',
              { className: 'dsh-mb-section-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--small',
                  disabled: filtered.length === 0,
                  title: t('selectAllLabel'),
                  'aria-label': t('selectAllLabel'),
                  onClick: () => {
                    setStatus(msg('selectionAll', { count: selectAllImages(filtered.map((image) => image.id)) }))
                  },
                },
                h(IconCheck, { size: 12 }),
                h('span', { className: 'dsh-mb-btn-text' }, t('selectAll')),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--small',
                  'aria-haspopup': 'dialog',
                  title: t('tagMergeTitle'),
                  'aria-label': t('tagMergeTitle'),
                  onClick: (event) => openTagManager(event.currentTarget),
                },
                h(IconTag, { size: 12 }),
                h('span', { className: 'dsh-mb-btn-text' }, t('tagMergeTitle')),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mb-toolbar' },
            h(
              'div',
              { className: 'dsh-mb-search' },
              h(
                'label',
                { className: 'dsh-mb-visually-hidden', htmlFor: 'dsh-mb-search-input' },
                t('searchLabel'),
              ),
              h('span', { className: 'dsh-mb-search-icon', 'aria-hidden': 'true' }, h(IconSearch, { size: 14 })),
              h('input', {
                ref: searchInputRef,
                id: 'dsh-mb-search-input',
                className: 'dsh-mb-input dsh-mb-search-input',
                type: 'search',
                value: state.searchQuery,
                placeholder: t('searchPlaceholder'),
                autoComplete: 'off',
                spellCheck: false,
                onChange: (event) => setSearchQuery(event.currentTarget.value),
                onKeyDown: (event) => {
                  if (event.key !== 'Escape') return
                  event.preventDefault()
                  event.stopPropagation()
                  onClearSearch()
                },
              }),
              state.searchQuery === ''
                ? null
                : h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-mb-search-clear',
                      'aria-label': t('searchClear'),
                      title: t('searchClear'),
                      onClick: onClearSearch,
                    },
                    h(IconClose, { size: 10 }),
                  ),
            ),
            h(
              'div',
              { className: 'dsh-mb-filters', role: 'group', 'aria-label': t('filterLabel') },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-chip',
                  'aria-pressed': state.tagFilter === '' ? 'true' : 'false',
                  onClick: () => setTagFilter(''),
                },
                h('span', null, t('allTags')),
                h('span', { className: 'dsh-mb-chip-count' }, String(images.length)),
              ),
              board.allTags.map((tag) =>
                h(
                  'button',
                  {
                    key: tag,
                    type: 'button',
                    className: 'dsh-mb-chip',
                    'aria-pressed': state.tagFilter === tag ? 'true' : 'false',
                    onClick: () => setTagFilter(state.tagFilter === tag ? '' : tag),
                  },
                  h('span', null, tag),
                  h('span', { className: 'dsh-mb-chip-count' }, String(countForTag(board, tag))),
                ),
              ),
            ),
          ),
          filtered.length === 0
            ? h(
                'div',
                { className: 'dsh-mb-no-results', role: 'status' },
                h(IconSearch, { size: 22 }),
                h('p', { className: 'dsh-mb-empty-title' }, t(searchNeedle === '' ? 'noMatches' : 'searchNoMatches')),
              )
            : h(
                React.Fragment,
                null,
                h('ul', { className: 'dsh-mb-grid' }, filtered.slice(0, renderLimit).map(renderCard)),
                canReorder && reorderDragId !== null
                  ? h(
                      'div',
                      {
                        className: 'dsh-mb-drop-end',
                        onDragOver: onEndDragOver,
                        onDrop: onEndDrop,
                      },
                      t('dropEnd'),
                    )
                  : null,
                h(LoadMore, {
                  hasMore: filtered.length > renderLimit,
                  onLoadMore: () => setRenderLimit((limit) => Math.min(limit + GALLERY_PAGE_SIZE, filtered.length)),
                  text: t('showMore'),
                  label: t('showMoreLabel'),
                }),
              ),
        )

      const renderMain = () => {
        if (board === null && state.loading) {
          return h(
            'div',
            { className: 'dsh-mb-skeleton-grid', role: 'status', 'aria-busy': 'true', 'aria-label': t('loading') },
            Array.from({ length: 8 }, (_, index) => h('div', { key: index, className: 'dsh-mb-skeleton' })),
          )
        }
        if (board === null) {
          return h(
            'div',
            { className: 'dsh-mb-empty' },
            h('div', { className: 'dsh-mb-empty-icon', 'aria-hidden': 'true' }, h(IconImage, { size: 30 })),
            h('p', { className: 'dsh-mb-empty-title' }, t('loadErrorTitle')),
            h('p', { className: 'dsh-mb-empty-body' }, t('loadErrorBody')),
            h(
              'div',
              { className: 'dsh-mb-empty-actions' },
              h(
                'button',
                { type: 'button', className: 'dsh-mb-btn dsh-mb-btn--primary', onClick: () => void refresh() },
                t('retry'),
              ),
            ),
          )
        }
        if (images.length === 0) {
          return h(
            'div',
            { className: 'dsh-mb-empty' },
            h('div', { className: 'dsh-mb-empty-icon', 'aria-hidden': 'true' }, h(IconImage, { size: 30 })),
            h('p', { className: 'dsh-mb-empty-title' }, t('emptyTitle')),
            h('p', { className: 'dsh-mb-empty-body' }, t('emptyBody')),
            h(
              'div',
              { className: 'dsh-mb-empty-actions' },
              h(
                'button',
                { type: 'button', className: 'dsh-mb-btn dsh-mb-btn--primary', onClick: openFilePicker },
                h(IconPlus, { size: 13 }),
                t('addImages'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn',
                  'aria-haspopup': 'dialog',
                  'aria-label': t('addFromLink'),
                  title: t('addFromLink'),
                  onClick: (event) => {
                    importOpenerRef.current = event.currentTarget
                    setImportOpen(true)
                  },
                },
                h(IconLink, { size: 13 }),
                t('addFromLink'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn',
                  disabled: state.uploading || pasting,
                  onClick: () => {
                    void onPasteImage()
                  },
                },
                h(IconClipboard, { size: 14 }),
                pasting ? t('pastingImage') : t('pasteImage'),
              ),
            ),
            h('p', { className: 'dsh-mb-empty-hint' }, t('emptyDragHint')),
          )
        }
        return h(React.Fragment, null, renderActiveStrip(), renderGallery())
      }

      const header = h(
        'header',
        { className: 'dsh-mb-header' },
        h(
          'div',
          { className: 'dsh-mb-head' },
          h('span', { className: 'dsh-mb-head-icon', 'aria-hidden': 'true' }, h(MoodboardIcon, { size: 21 })),
          h(
            'div',
            { className: 'dsh-mb-head-text' },
            h('h1', { className: 'dsh-mb-title' }, t('panel')),
            h(
              'div',
              { className: 'dsh-mb-meta' },
              h('span', { className: 'dsh-mb-meta-pill' }, imageCountText(t, images.length)),
              h(
                'span',
                { className: 'dsh-mb-meta-pill dsh-mb-meta-pill--amber' },
                h(IconPin, { size: 10 }),
                pinnedCountText(t, pinnedImages.length),
              ),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dsh-mb-header-actions' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--icon dsh-mb-btn--ghost',
              'aria-label': t('shortcutsOpenLabel'),
              title: t('shortcutsOpenLabel'),
              'aria-haspopup': 'dialog',
              onClick: (event) => {
                helpOpenerRef.current = event.currentTarget
                setHelpOpen(true)
              },
            },
            h(IconHelp, { size: 15 }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn',
              disabled: copying || images.length === 0,
              'aria-label': t('copyBrief'),
              title: t('copyBrief'),
              onClick: onCopyBrief,
            },
            h(IconCopy, { size: 13 }),
            h('span', { className: 'dsh-mb-btn-text' }, copying ? t('copyingBrief') : t('copyBrief')),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn',
              disabled: state.uploading || pasting,
              'aria-label': t('pasteImage'),
              title: t('pasteHint'),
              onClick: () => {
                void onPasteImage()
              },
            },
            h(IconClipboard, { size: 14 }),
            h('span', { className: 'dsh-mb-btn-text' }, pasting ? t('pastingImage') : t('pasteImage')),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn',
              'aria-haspopup': 'dialog',
              'aria-label': t('addFromLink'),
              title: t('addFromLink'),
              onClick: (event) => {
                importOpenerRef.current = event.currentTarget
                setImportOpen(true)
              },
            },
            h(IconLink, { size: 13 }),
            h('span', { className: 'dsh-mb-btn-text' }, t('addFromLink')),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mb-btn dsh-mb-btn--primary',
              disabled: state.uploading,
              onClick: openFilePicker,
            },
            h(IconPlus, { size: 13 }),
            t('addImages'),
          ),
          h(
            'a',
            {
              className: 'dsh-mb-btn dsh-mb-btn--icon dsh-mb-btn--ghost',
              href: STAR_SUITE_URL,
              target: '_blank',
              rel: 'noopener noreferrer',
              'aria-label': t('starSuiteTitle'),
              title: t('starSuiteTitle'),
              style: { fontSize: '15px', lineHeight: '1', textDecoration: 'none' },
            },
            '\u2605',
          ),
        ),
      )

      const errorBanner =
        state.error !== ''
          ? h(
              'div',
              { className: 'dsh-mb-banner', role: 'alert' },
              h('p', { className: 'dsh-mb-banner-text' }, state.error),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--icon',
                  'aria-label': t('dismiss'),
                  title: t('dismiss'),
                  onClick: clearError,
                },
                h(IconClose, { size: 12 }),
              ),
            )
          : null

      const uploads =
        state.uploads.length === 0
          ? null
          : h(
              'div',
              { className: 'dsh-mb-uploads-head', role: 'region', 'aria-label': t('uploadsHeading') },
              h(
                'ul',
                { className: 'dsh-mb-uploads' },
                state.uploads.map((entry) =>
                  h(
                    'li',
                    { key: entry.key, className: 'dsh-mb-upload-row', 'data-state': entry.state },
                    h('span', null, entry.message),
                  ),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mb-btn dsh-mb-btn--small dsh-mb-btn--ghost',
                  disabled: state.uploading,
                  title: t('clearUploads'),
                  'aria-label': t('clearUploads'),
                  onClick: clearUploads,
                },
                h(IconClose, { size: 11 }),
                h('span', { className: 'dsh-mb-btn-text' }, t('clearUploads')),
              ),
            )

      const pendingBar =
        selectedImage !== null && state.pendingSelectId !== undefined
          ? h(
              'div',
              {
                className: 'dsh-mb-pending',
                role: 'alert',
                onKeyDown: (event) => {
                  if (event.key !== 'Escape') return
                  event.preventDefault()
                  cancelPendingSelect()
                },
              },
              h('span', null, t('discardTitle')),
              h(
                'div',
                { className: 'dsh-mb-pending-actions' },
                h(
                  'button',
                  {
                    ref: discardRef,
                    type: 'button',
                    className: 'dsh-mb-btn dsh-mb-btn--primary',
                    onClick: confirmSelect,
                  },
                  t('discard'),
                ),
                h('button', { type: 'button', className: 'dsh-mb-btn', onClick: cancelPendingSelect }, t('keepEditing')),
              ),
            )
          : null

      const detailsPanel =
        selectedImage === null
          ? null
          : h(
              'div',
              { className: 'dsh-mb-side', role: 'region', 'aria-label': t('details') },
              pendingBar,
              h(MetadataPanel, {
                key: selectedImage.id,
                image: selectedImage,
                t,
                mutating: state.mutating,
                canMove: canReorder,
                onMove: (offset) => {
                  void moveCardByOffset(selectedImage.id, offset)
                },
                onClose: closeDetails,
              }),
            )

      // One shared suggestion source for every tag input on the page.
      const tagSuggestionList = h(
        'datalist',
        { id: TAG_SUGGESTIONS_ID },
        tagSuggestions.map((tag) => h('option', { key: tag, value: tag })),
      )

      return h(
        'section',
        {
          className: 'dsh-mb-page',
          'data-drag': dragActive ? 'true' : 'false',
          'data-bulk': state.selectedIds.length > 1 ? 'true' : 'false',
          'aria-label': t('panel'),
          'aria-busy': state.mutating || state.uploading ? 'true' : undefined,
          onDragEnter,
          onDragOver,
          onDragLeave,
          onDrop,
        },
        injectStyle('dsh-mb-page-css', PAGE_CSS),
        tagSuggestionList,
        h(
          'div',
          { className: 'dsh-mb-visually-hidden', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
          state.statusText,
        ),
        header,
        errorBanner,
        uploads,
        h('div', { className: 'dsh-mb-body' }, h('div', { className: 'dsh-mb-main' }, renderMain()), detailsPanel),
        state.selectedIds.length > 1
          ? h(BulkBar, {
              count: state.selectedIds.length,
              mutating: state.mutating,
              visibleIds: visibleIdsRef.current,
              t,
            })
          : null,
        lightboxImage === null
          ? null
          : h(Lightbox, {
              image: lightboxImage,
              list: lightboxList,
              t,
              mutating: state.mutating,
              onClose: closeLightbox,
              onNavigate: setLightboxId,
              onEditDetails: (id) => {
                selectSingleImage(id)
                closeLightbox()
              },
            }),
        helpOpen
          ? h(ShortcutsDialog, { t, onClose: () => setHelpOpen(false), openerRef: helpOpenerRef })
          : null,
        mergeOpen
          ? h(TagMergeDialog, {
              board,
              t,
              openerRef: mergeOpenerRef,
              onClose: closeTagManager,
            })
          : null,
        importOpen
          ? h(ImportDialog, {
              t,
              openerRef: importOpenerRef,
              onClose: () => setImportOpen(false),
            })
          : null,
        dragActive
          ? h(
              'div',
              { className: 'dsh-mb-drop-overlay' },
              h('span', { className: 'dsh-mb-drop-overlay-icon', 'aria-hidden': 'true' }, h(IconImage, { size: 26 })),
              t('dropOverlay'),
            )
          : null,
        h('input', {
          ref: fileInputRef,
          type: 'file',
          accept: 'image/*',
          'aria-label': t('addImages'),
          multiple: true,
          className: 'dsh-mb-visually-hidden',
          tabIndex: -1,
          'aria-hidden': 'true',
          onChange: onFileInputChange,
        }),
        h('input', {
          ref: replaceInputRef,
          type: 'file',
          accept: 'image/*',
          'aria-label': t('replace'),
          className: 'dsh-mb-visually-hidden',
          tabIndex: -1,
          'aria-hidden': 'true',
          onChange: onReplaceInputChange,
        }),
      )
    }

    // ---------------------------------------------------------------------------
    // Composer control
    // ---------------------------------------------------------------------------

    function ReferenceButton(props) {
      const t = getTranslator(props)
      // Only the two counts: the composer must not re-render on every store change.
      const imageTotal = useStoreSelector((current) => (current.board === null ? 0 : current.board.images.length))
      const pinnedCount = useStoreSelector((current) => (current.board === null ? 0 : current.board.pinned.length))
      const draft = props.useInput((value) => (value === undefined || value === null ? '' : value.draft || ''))
      const disabled = imageTotal === 0
      const title = disabled ? t('referenceEmpty') : t('referenceInsert')
      return h(
        React.Fragment,
        null,
        injectStyle('dsh-mb-reference-css', REFERENCE_CSS),
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mb-ref-btn',
            'aria-label': title,
            title,
            disabled,
            style: {
              cursor: disabled ? 'default' : 'pointer',
            },
            onClick: (event) => {
              const handled = insertReferenceDirective(props.inputActions, draft, pinnedCount, t)
              if (handled) focusComposerEditor(event.currentTarget)
            },
          },
          h(MoodboardIcon, { size: 14 }),
          h('span', null, t('reference')),
        ),
      )
    }

    // ---------------------------------------------------------------------------
    // My Plugins: Settings tab + version check
    // ---------------------------------------------------------------------------

    const SETTINGS_CSS = [
      '.dsh-mb-settings{display:flex;flex-direction:column;gap:14px;min-width:0;max-width:640px;padding:16px 0}',
      '.dsh-mb-settings__head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.dsh-mb-settings__title{margin:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.dsh-mb-settings__state{display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:999px;font-size:11px;line-height:16px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-mb-settings__state[data-tone="ok"]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.dsh-mb-settings__state[data-tone="info"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);color:var(--dsw-alias-label-primary)}',
      '.dsh-mb-settings__form{display:grid;gap:8px}',
      '.dsh-mb-settings__label{font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.dsh-mb-settings__row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.dsh-mb-settings__input{box-sizing:border-box;flex:1 1 240px;min-height:32px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-fill-l3);color:var(--dsw-alias-label-primary);font:inherit}',
      '.dsh-mb-settings__input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dsh-mb-settings__save{box-sizing:border-box;min-height:32px;padding:4px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-fill-l3);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}',
      '.dsh-mb-settings__save:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dsh-mb-settings__save:disabled{opacity:.5;cursor:default}',
      '.dsh-mb-settings__note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-mb-settings__status{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-success-primary)}',
      '.dsh-mb-settings__status[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}',
      '@media (hover:hover){.dsh-mb-settings__save:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}',
    ].join('')

    /**
     * Settings for My Plugins -> Moodboard -> Settings. The Host owns the only
     * user-configurable setting (the Mobbin API key in sources.json); this form
     * reads the safe status and saves through the same file the import dialog
     * reads. The saved key itself never comes back to the browser.
     */
    function MoodboardSetting({ t }) {
      const [settings, setSettings] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState('')
      const [value, setValue] = useState('')
      const [saving, setSaving] = useState(false)
      const [saveError, setSaveError] = useState('')
      const [notice, setNotice] = useState('')
      const sequence = useRef(0)

      useEffect(() => {
        const current = ++sequence.current
        setLoading(true)
        fetch(SETTINGS_PATH, { headers: { accept: 'application/json' } })
          .then(async (response) => {
            if (!response || response.ok !== true) throw new Error('HTTP ' + (response ? response.status : 0))
            return response.json()
          })
          .then((payload) => {
            if (current !== sequence.current) return
            if (payload === null || typeof payload !== 'object' || payload.ok !== true) {
              throw new Error(t('settingsLoadFailed', { message: 'invalid payload' }))
            }
            setSettings(payload)
            setLoadError('')
          })
          .catch((error) => {
            if (current !== sequence.current) return
            setLoadError(messageOf(error))
          })
          .finally(() => {
            if (current === sequence.current) setLoading(false)
          })
        return () => {
          sequence.current += 1
        }
      }, [])

      async function save(event) {
        if (event !== undefined && event !== null && typeof event.preventDefault === 'function') event.preventDefault()
        if (saving) return
        const submitted = value.trim()
        setSaving(true)
        setSaveError('')
        setNotice('')
        try {
          const response = await fetch(SETTINGS_PATH, {
            method: 'POST',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ mobbinApiKey: submitted }),
          })
          if (!response || response.ok !== true) throw new Error('HTTP ' + (response ? response.status : 0))
          const payload = await response.json()
          if (payload === null || typeof payload !== 'object' || payload.ok !== true) {
            throw new Error(t('settingsSaveFailed', { message: 'invalid payload' }))
          }
          setSettings(payload)
          setValue('')
          setNotice(submitted === '' ? 'settingsCleared' : 'settingsSaved')
        } catch (error) {
          setSaveError(messageOf(error))
        } finally {
          setSaving(false)
        }
      }

      const configuration = settings !== null && typeof settings === 'object' ? settings : null
      const mobbin = configuration !== null && configuration.mobbin !== null && typeof configuration.mobbin === 'object'
        ? configuration.mobbin
        : null
      const configured = mobbin !== null && mobbin.configured === true
      const source = mobbin !== null && typeof mobbin.source === 'string' ? mobbin.source : null
      const envSet = mobbin !== null && mobbin.envSet === true
      const fileConfigured = mobbin !== null && mobbin.fileConfigured === true
      const configPath = configuration !== null && typeof configuration.configPath === 'string' && configuration.configPath !== ''
        ? configuration.configPath
        : IMPORT_CONFIG_PATH_FALLBACK
      const statusKey = source === 'env' ? 'settingsConfiguredEnv' : configured ? 'settingsConfiguredFile' : 'settingsNotConfigured'
      const statusTone = configured ? (source === 'env' ? 'info' : 'ok') : 'warn'
      const canSave = !saving && !loading && (value.trim() !== '' || fileConfigured)

      return h(
        'div',
        { className: 'dsh-mb-settings', 'data-plugin-moodboard-settings': '' },
        injectStyle('dsh-mb-settings-css', SETTINGS_CSS),
        h(
          'div',
          { className: 'dsh-mb-settings__head' },
          h('h4', { className: 'dsh-mb-settings__title' }, t('settingsTitle')),
          loading ? null : h('span', { className: 'dsh-mb-settings__state', 'data-tone': statusTone }, t(statusKey)),
        ),
        loading
          ? h('p', { className: 'dsh-mb-settings__note', role: 'status' }, t('settingsLoading'))
          : loadError !== ''
            ? h('p', { className: 'dsh-mb-settings__note', role: 'alert' }, t('settingsLoadFailed', { message: loadError }))
            : h(
                'form',
                { className: 'dsh-mb-settings__form', onSubmit: save },
                h('label', { className: 'dsh-mb-settings__label', htmlFor: 'dsh-mb-settings-mobbin-key' }, t('settingsMobbinLabel')),
                h(
                  'div',
                  { className: 'dsh-mb-settings__row' },
                  h('input', {
                    id: 'dsh-mb-settings-mobbin-key',
                    className: 'dsh-mb-settings__input',
                    type: 'password',
                    autoComplete: 'off',
                    spellCheck: false,
                    value,
                    placeholder: t('settingsMobbinPlaceholder'),
                    disabled: saving,
                    onChange: (event) => {
                      setValue(event.target.value)
                      setNotice('')
                      setSaveError('')
                    },
                  }),
                  h(
                    'button',
                    { type: 'submit', className: 'dsh-mb-settings__save', disabled: !canSave },
                    saving ? t('settingsSaving') : t('settingsSave'),
                  ),
                ),
                h('p', { className: 'dsh-mb-settings__note' }, t('settingsMobbinHint', { path: configPath })),
                envSet ? h('p', { className: 'dsh-mb-settings__note', role: 'status' }, t('settingsMobbinEnvNote')) : null,
                h('p', { className: 'dsh-mb-settings__note' }, t('settingsEmptyHint')),
                h('p', { className: 'dsh-mb-settings__note' }, t('settingsArenaNote')),
                notice === '' ? null : h('p', { className: 'dsh-mb-settings__status', role: 'status' }, t(notice)),
                saveError === ''
                  ? null
                  : h('p', { className: 'dsh-mb-settings__status', role: 'alert', 'data-tone': 'error' }, t('settingsSaveFailed', { message: saveError })),
              ),
      )
    }

    const VERSION_CSS = [
      '.dsh-mb-version{display:flex;flex-direction:column;gap:12px;min-width:0;max-width:720px;margin-top:24px;padding-top:20px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.dsh-mb-version__head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.dsh-mb-version__title{margin:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.dsh-mb-version__check{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;padding:4px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.dsh-mb-version__check:disabled{opacity:.5;cursor:default}',
      '.dsh-mb-version__check:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dsh-mb-version__panel{display:flex;align-items:center;gap:12px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-mb-version__glyph{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.dsh-mb-version__glyph[data-tone="info"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-brand-primary)}',
      '.dsh-mb-version__glyph[data-tone="warn"]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-mb-version__glyph[data-tone="error"]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.dsh-mb-version__text{display:grid;gap:2px;min-width:0}',
      '.dsh-mb-version__status{font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.dsh-mb-version__sub{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-mb-version__facts{display:flex;flex-wrap:wrap;gap:12px 40px;margin:0}',
      '.dsh-mb-version__fact{display:grid;gap:2px}',
      '.dsh-mb-version__fact dt{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-mb-version__fact dd{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
      '.dsh-mb-version__footer{display:grid;gap:6px}',
      '.dsh-mb-version__link{justify-self:start;font-size:12px;line-height:18px;color:var(--dsw-alias-brand-primary);text-decoration:none}',
      '.dsh-mb-version__note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-mb-version__spinner{box-sizing:border-box;width:14px;height:14px;border:2px solid var(--dsw-alias-state-idle-primary,var(--dsw-alias-border-l2));border-top-color:var(--dsw-alias-label-primary);border-radius:50%;animation:dsh-mb-version-spin .8s linear infinite}',
      '@keyframes dsh-mb-version-spin{to{transform:rotate(360deg)}}',
      '@media (hover:hover){.dsh-mb-version__check:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}.dsh-mb-version__link:hover{text-decoration:underline}}',
      '@media (prefers-reduced-motion:reduce){.dsh-mb-version__spinner{animation:none}}',
      '.dsh-mb-version--rail{max-width:none;margin-top:0;padding-top:0;border-top:0;gap:10px}',
    ].join('')

    function versionPad2(value) {
      return String(value).padStart(2, '0')
    }

    /** Local wall-clock time of a check, as 24-hour HH:MM. */
    function formatVersionCheckedAt(milliseconds) {
      const date = new Date(milliseconds)
      return versionPad2(date.getHours()) + ':' + versionPad2(date.getMinutes())
    }

    /** Inline refresh glyph; built when rendered so the module factory never calls h at load time. */
    function VersionRefreshGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M13 8a5 5 0 1 1-1.5-3.6' }),
        h('path', { d: 'M13.4 2.8v3h-3' }),
      )
    }

    const VERSION_GLYPH_PATHS = {
      ok: [['path', { key: 'check', d: 'M3.2 8.4l3 3 6.6-6.8' }]],
      info: [
        ['path', { key: 'shaft', d: 'M8 2.6v8.2' }],
        ['path', { key: 'head', d: 'M4.8 7.6L8 10.8l3.2-3.2' }],
        ['path', { key: 'base', d: 'M3 13.4h10' }],
      ],
      warn: [
        ['path', { key: 'triangle', d: 'M8 2.4l6 10.4H2z' }],
        ['path', { key: 'mark', d: 'M8 6.2v3.4' }],
        ['circle', { key: 'dot', cx: 8, cy: 11.6, r: 0.6, fill: 'currentColor', stroke: 'none' }],
      ],
      error: [
        ['circle', { key: 'circle', cx: 8, cy: 8, r: 5.6 }],
        ['path', { key: 'x1', d: 'M5.8 5.8l4.4 4.4' }],
        ['path', { key: 'x2', d: 'M10.2 5.8l-4.4 4.4' }],
      ],
    }

    function VersionGlyph({ tone }) {
      const paths = VERSION_GLYPH_PATHS[tone] ?? VERSION_GLYPH_PATHS.warn
      return h('span', { className: 'dsh-mb-version__glyph', 'data-tone': tone, 'aria-hidden': 'true' },
        h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
          ...paths.map(([type, props]) => h(type, props))),
      )
    }

    /**
     * Latest release on the Moodboard plugin page. The Host asks npm for the
     * latest release; this card compares it with the running package and lets
     * the user ask again. A linked local copy is never replaced here.
     */
    function VersionInformation({ t }) {
      const [result, setResult] = useState(null)
      const [failed, setFailed] = useState(false)
      const [busy, setBusy] = useState(true)
      const sequence = useRef(0)

      async function load(refresh) {
        const current = ++sequence.current
        setBusy(true)
        setFailed(false)
        try {
          const response = await fetch(VERSION_PATH + (refresh ? '?refresh=1' : ''), { headers: { accept: 'application/json' } })
          if (!response || response.ok !== true) throw new Error('HTTP ' + (response ? response.status : 0))
          const value = await response.json()
          if (current !== sequence.current) return
          setResult(value)
        } catch {
          if (current !== sequence.current) return
          setFailed(true)
        } finally {
          if (current === sequence.current) setBusy(false)
        }
      }

      useEffect(() => {
        void load(false)
        return () => { sequence.current += 1 }
      }, [])

      let tone = 'ok'
      let title = t('versionChecking')
      let sub = null
      const checkedAt = result !== null && typeof result === 'object' && Number.isFinite(result.checkedAt)
        ? formatVersionCheckedAt(result.checkedAt)
        : null
      if (failed) {
        tone = 'error'
        title = t('versionUnreachable')
        sub = t('versionUnreachableDetail')
      } else if (result !== null && typeof result === 'object') {
        if (result.status === 'update-available') {
          tone = 'info'
          title = t('versionAvailable', { version: result.latest })
          sub = checkedAt === null ? null : t('versionLastChecked', { time: checkedAt })
        } else if (result.status === 'ahead') {
          tone = 'info'
          title = t('versionAhead')
          sub = t('versionAheadDetail', { current: result.current, latest: result.latest })
        } else if (result.status === 'unpublished') {
          tone = 'warn'
          title = t('versionUnpublished')
          sub = t('versionUnpublishedDetail')
        } else if (result.status === 'unknown') {
          tone = 'warn'
          title = t('versionUnknown')
          sub = t('versionUnknownDetail', { current: result.current, latest: result.latest })
        } else if (result.status === 'unreachable') {
          tone = 'error'
          title = t('versionUnreachable')
          sub = t('versionUnreachableDetail')
        } else {
          title = t('versionUpToDate')
          sub = checkedAt === null ? null : t('versionLastChecked', { time: checkedAt })
        }
      }

      const facts = result !== null && typeof result === 'object' && typeof result.latest === 'string'
        ? h('dl', { className: 'dsh-mb-version__facts' },
            h('div', { className: 'dsh-mb-version__fact' }, h('dt', null, t('versionLatest')), h('dd', null, result.latest)),
          )
        : null
      const footer = result !== null && typeof result === 'object' && result.status === 'update-available'
        ? h('div', { className: 'dsh-mb-version__footer' },
            typeof result.releaseUrl === 'string'
              ? h('a', { className: 'dsh-mb-version__link', href: result.releaseUrl, target: '_blank', rel: 'noopener noreferrer' }, t('versionRelease'))
              : null,
            h('p', { className: 'dsh-mb-version__note' }, t('versionLinkedNote')),
          )
        : null

      return h('div', {
        className: 'dsh-mb-version dsh-mb-version--rail',
        'data-plugin-version-check': busy && result === null ? 'checking' : failed ? 'error' : (result?.status ?? 'unknown'),
      },
        h('style', null, VERSION_CSS),
        h('div', { className: 'dsh-mb-version__head' },
          h('h4', { className: 'dsh-mb-version__title' }, t('versionRailTitle')),
          h('button', { type: 'button', className: 'dsh-mb-version__check', disabled: busy, onClick: () => { void load(true) } },
            h(VersionRefreshGlyph),
            h('span', null, busy ? t('versionChecking') : t('versionCheck')),
          ),
        ),
        h('div', { className: 'dsh-mb-version__panel', role: 'status', 'aria-live': 'polite' },
          busy && result === null
            ? h('span', { className: 'dsh-mb-version__spinner', 'aria-hidden': 'true' })
            : h(VersionGlyph, { tone }),
          h('div', { className: 'dsh-mb-version__text' },
            h('span', { className: 'dsh-mb-version__status' }, title),
            sub === null ? null : h('span', { className: 'dsh-mb-version__sub' }, sub),
          ),
        ),
        facts,
        footer,
      )
    }

    const VERSION_RAIL_SELECTOR = '[data-plugin-detail="' + PACKAGE_NAME + '"] [data-package-info]'

    /**
     * The plugin page owns the right-hand version rail but declares no slot
     * inside it. Mount the status card as the rail's last child, after the
     * native version facts, so it stays beside the settings instead of
     * scrolling below the form. The card is never rendered in the main column.
     */
    function VersionRail({ t }) {
      const [mount, setMount] = useState(null)
      useEffect(() => {
        if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return undefined
        const aside = document.querySelector(VERSION_RAIL_SELECTOR)
        if (aside === null || typeof aside.append !== 'function') return undefined
        const container = document.createElement('div')
        container.className = 'dsh-mb-version-rail'
        container.setAttribute('data-plugin-version-rail', '')
        aside.append(container)
        setMount(container)
        return () => { container.remove() }
      }, [])
      if (mount === null) return null
      return ReactDOM.createPortal(h(VersionInformation, { t }), mount)
    }


    // ---------------------------------------------------------------------------
    // Plugin entry
    // ---------------------------------------------------------------------------

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        disposed = false
        ctx.effect(() => ctx.locale.register(NS, DICTIONARIES))
        const t = ctx.locale.bind(NS)
        activeTranslate = t

        ctx.effect(() => {
          void refresh()
        })

        ctx.effect(() => startBoardSync())

        ctx.effect(() => () => {
          stopBoardSync()
          disposeImageUrls()
          removeInjectedStyles()
        })

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: 'moodboard',
              order: 20,
              label: () => t('panel'),
            },
            MoodboardIcon,
          ),
        )

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: 'moodboard',
              locale: NS,
            },
            MoodboardPage,
          ),
        )

        // The plugin's settings surface on My Plugins -> Moodboard -> Settings.
        ctx.slots.inject('plugins.bundle.config', () =>
          ctx.slots.register(
            { name: 'plugins.bundle.config', key: PACKAGE_NAME },
            (props) => (props?.view === 'summary' ? h('span', null, t('summary')) : h(MoodboardSetting, { t })),
          ),
        )

        // Version check beside the settings for this locally linked bundle.
        ctx.slots.inject('plugins.bundle.settings', () =>
          ctx.slots.register(
            { name: 'plugins.bundle.settings', id: 'moodboard-version', order: 60, label: () => t('versionTitle') },
            (props) => (props?.subject?.pkg?.name === PACKAGE_NAME ? h(VersionRail, { t }) : null),
          ),
        )

        ctx.slots.inject('conversation.input.right', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.right',
              id: 'moodboard',
              order: 15,
              locale: NS,
              label: () => t('reference'),
            },
            ReferenceButton,
          ),
        )
      },
    }
  },
})
