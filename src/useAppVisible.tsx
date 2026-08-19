import React from "react";

let visible = logseq.isMainUIVisible;

const subscribeToUIVisible = (onChange: () => void) => {
  const handler = ({ visible: nextVisible }: { visible: boolean }) => {
    visible = nextVisible;
    onChange();
  };
  logseq.on("ui:visible:changed", handler);
  return () => {
    logseq.off("ui:visible:changed", handler);
  };
};

export const useAppVisible = () => {
  return React.useSyncExternalStore(subscribeToUIVisible, () => visible);
};
