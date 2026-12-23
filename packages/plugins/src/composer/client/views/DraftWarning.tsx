export default function DraftWarning(props: { onRetry: () => void }) {
  return (
    <div class="composer-draft-warning flex-align-center">
      draft failed to save
      <button class="btn-reset" onClick={props.onRetry} type="button">
        retry
      </button>
    </div>
  );
}
