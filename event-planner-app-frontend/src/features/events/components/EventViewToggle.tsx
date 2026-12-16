import { useDispatch, useSelector } from "react-redux";
import { Rows2, TextAlignJustify } from "lucide-react";
import type { RootState } from "../../../store";
import { SegmentedControl, type SegmentedOption } from "../../../components";
import {
  setEventViewMode,
  type EventViewMode,
} from "../service/eventViewSlice";

const VIEW_MODE_OPTIONS: SegmentedOption<EventViewMode>[] = [
  { value: "detailed", label: "Detailed", icon: <Rows2 size={16} /> },
  { value: "compact", label: "Compact", icon: <TextAlignJustify size={16} /> },
];

export default function EventViewToggle() {
  const viewMode = useSelector((state: RootState) => state.eventView.mode);
  const dispatch = useDispatch();

  return (
    <SegmentedControl
      label="Event view"
      options={VIEW_MODE_OPTIONS}
      value={viewMode}
      onChange={(mode) => dispatch(setEventViewMode(mode))}
    />
  );
}
