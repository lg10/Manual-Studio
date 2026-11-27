use std::collections::HashMap;
use std::sync::{Arc, OnceLock};

use typst::diag::{FileError, FileResult};
use typst::foundations::{Bytes, Datetime};
use typst::syntax::{FileId, RootedPath, Source, VirtualPath, VirtualRoot};
use typst::text::{Font, FontBook};
use typst::utils::LazyHash;
use typst::{Library, LibraryExt, World};
use typst_kit::fonts::FontStore;

/// 系统字体扫描很贵，整个进程只做一次。
fn shared_fonts() -> Arc<FontStore> {
    static FONTS: OnceLock<Arc<FontStore>> = OnceLock::new();
    FONTS
        .get_or_init(|| {
            let mut fonts = FontStore::new();
            fonts.extend(typst_kit::fonts::embedded());
            fonts.extend(typst_kit::fonts::system());
            Arc::new(fonts)
        })
        .clone()
}

pub fn warm_fonts() {
    let _ = shared_fonts();
}

pub struct InMemoryWorld {
    library: LazyHash<Library>,
    fonts: Arc<FontStore>,
    main: FileId,
    sources: HashMap<FileId, Source>,
    /// 资源库图片，键为不带前导斜杠的虚拟路径，例如 `assets/abc.png`。
    files: HashMap<String, Bytes>,
}

impl InMemoryWorld {
    pub fn with_files(main_text: String, files: HashMap<String, Bytes>) -> Self {
        let main = RootedPath::new(
            VirtualRoot::Project,
            VirtualPath::new("main.typ").expect("valid virtual path"),
        )
        .intern();
        let source = Source::new(main, main_text);
        let mut sources = HashMap::new();
        sources.insert(main, source);

        Self {
            library: LazyHash::new(Library::builder().build()),
            fonts: shared_fonts(),
            main,
            sources,
            files,
        }
    }
}

impl World for InMemoryWorld {
    fn library(&self) -> &LazyHash<Library> {
        &self.library
    }

    fn book(&self) -> &LazyHash<FontBook> {
        self.fonts.book()
    }

    fn main(&self) -> FileId {
        self.main
    }

    fn source(&self, id: FileId) -> FileResult<Source> {
        self.sources.get(&id).cloned().ok_or_else(|| {
            FileError::NotFound(id.vpath().get_without_slash().to_string().into())
        })
    }

    fn file(&self, id: FileId) -> FileResult<Bytes> {
        let key = id.vpath().get_without_slash();
        self.files.get(key).cloned().ok_or_else(|| {
            FileError::NotFound(id.vpath().get_without_slash().to_string().into())
        })
    }

    fn font(&self, index: usize) -> Option<Font> {
        self.fonts.font(index)
    }

    fn today(&self, _offset: Option<typst::foundations::Duration>) -> Option<Datetime> {
        None
    }
}
