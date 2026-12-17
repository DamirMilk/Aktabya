interface Props {
  visible: boolean;
  /** Showing one release on its own: offer Play all too. */
  single: boolean;
  onHome: () => void;
  onPlayAll: () => void;
}

/** At the end of the way: back to the covers, or on to all releases in a row. */
export function End({ visible, single, onHome, onPlayAll }: Props) {
  return (
    <div className="end" data-visible={visible} inert={!visible}>
      <button className="button" onClick={onHome}>
        Releases
      </button>
      {single && (
        <button className="button" onClick={onPlayAll}>
          Play all
        </button>
      )}
    </div>
  );
}
