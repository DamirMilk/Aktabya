interface Props {
  visible: boolean;
  /** Showing one release on its own: offer Everything too. */
  single: boolean;
  onHome: () => void;
  onEverything: () => void;
}

/** At the end of the way: back to the covers, or on to everything. */
export function End({ visible, single, onHome, onEverything }: Props) {
  return (
    <div className="end" data-visible={visible} inert={!visible}>
      <button className="button" onClick={onHome}>
        All releases
      </button>
      {single && (
        <button className="button" onClick={onEverything}>
          Everything
        </button>
      )}
    </div>
  );
}
