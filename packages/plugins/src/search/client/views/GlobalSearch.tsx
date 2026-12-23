import { service } from "@slock/core/solid";
import { Icon, Modal } from "@slock/ui";
import { Show } from "solid-js";
import { DEFAULT_INPUTS } from "../searchQuery";
import SearchSurface from "./SearchSurface";

const searchStore = service("search");
const share = service("message-links.share");

export default function GlobalSearch(props: { onClose: () => void }) {
  const close = () => {
    share.clearPendingShare();
    props.onClose();
  };
  const searchMessages = (query: string) => {
    close();
    searchStore.openSearch(query);
  };
  return (
    <Modal align="top" ariaLabel="Search Slack" class="search-modal" onClose={close}>
      <Show when={share.pendingShareText()}>
        {(text) => (
          <div class="search-share-banner flex-align-center">
            <Icon class="flex-shrink-0" name="share" size={13} />
            <span class="truncate">Pick where to send: {text()}</span>
          </div>
        )}
      </Show>
      <SearchSurface
        initial={DEFAULT_INPUTS}
        jumpOnly={!!share.pendingShareText()}
        onOpened={props.onClose}
        searchMessages={searchMessages}
      />
    </Modal>
  );
}
