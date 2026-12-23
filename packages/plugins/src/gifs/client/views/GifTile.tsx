import { service } from "@slock/core/solid";
import { IconButton } from "@slock/ui";
import { createSignal } from "solid-js";
import type { Gif } from "../store";

const gifs = service("gifs");

const MIN_RATIO = 0.6;
const MAX_RATIO = 2.2;

export default function GifTile(props: {
  gif: Gif;
  index: number;
  onFocus: () => void;
  onSelect: () => void;
}) {
  const [loaded, setLoaded] = createSignal<number>();
  const ratio = () => {
    const { width, height } = props.gif;
    const natural = width && height ? width / height : (loaded() ?? 1);
    return Math.min(MAX_RATIO, Math.max(MIN_RATIO, natural));
  };

  return (
    <div class="gif-picker-tile" style={{ "--ratio": ratio() }}>
      <button
        class="gif-picker-select"
        data-gif-index={props.index}
        onClick={props.onSelect}
        onFocus={props.onFocus}
        onKeyDown={(e) => {
          if (e.key === "f") gifs.toggleFavorite(props.gif);
        }}
        type="button"
      >
        <img
          alt=""
          loading="lazy"
          onLoad={(e) => setLoaded(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
          src={props.gif.preview}
        />
      </button>
      <IconButton
        active={gifs.isFavorite(props.gif)}
        class="gif-picker-star"
        icon={gifs.isFavorite(props.gif) ? "star-filled" : "star"}
        aria-label={gifs.isFavorite(props.gif) ? "Remove from favorites" : "Add to favorites"}
        onClick={() => gifs.toggleFavorite(props.gif)}
        size="sm"
      />
    </div>
  );
}
