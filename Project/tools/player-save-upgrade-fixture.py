"""Compile one private next-format player for the cross-version browser regression."""
import argparse
import importlib.util
import os
from pathlib import Path
import shutil


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="ZIP in a dedicated Project/temp QA directory")
    args = parser.parse_args()
    tools = Path(__file__).resolve().parent
    root = tools.parent
    output = args.output.resolve()
    if not output.parent.is_relative_to((root / "temp").resolve()) or output.suffix != ".zip":
        parser.error("The simulated update belongs in the project's temporary directory")
    spec = importlib.util.spec_from_file_location("player_builder", tools / "mobile-release.py")
    builder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(builder)
    ordinary_stage = builder.stage
    script = Path("assets/scripts/PlayerSaveStorage.ts")
    source, staged = root / script, builder.STAGE / script
    signature = "migrations: readonly Migration[] = MIGRATIONS"
    conversion = """migrations: readonly Migration[] = [...MIGRATIONS, records => {
        const economyKey = 'project.economy.v1';
        if (new URLSearchParams(location.search).get('qaSaveConversion') === 'omit') {
            const {[economyKey]: omitted, ...remaining} = records;
            return remaining;
        }
        const economy = JSON.parse(records[economyKey]);
        return {...records, [economyKey]: JSON.stringify({...economy, loadoutPreset: 0})};
    }]"""

    def stage_next(taptap=False):
        images = ordinary_stage(taptap=taptap)
        text = source.read_text(encoding="utf-8")
        if staged.read_bytes() != source.read_bytes() or text.count(signature) != 1:
            raise ValueError("Cannot identify the production save migration registry")
        staged.write_text(text.replace(signature, conversion), encoding="utf-8")
        return images

    with builder.build_lock():
        try:
            builder.stage = stage_next
            editor = os.getenv("COCOS_CREATOR", "E:/CocosEditors/Creator/3.8.8/CocosCreator.exe")
            builder.build(editor, False, output)
        finally:
            if staged.is_file():
                shutil.copy2(source, staged)
                assert staged.read_bytes() == source.read_bytes()


if __name__ == "__main__":
    main()
