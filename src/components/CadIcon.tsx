import React from "react";

interface CadIconProps {
  name: string;
  size?: number;
  theme?: "dark" | "light";
  className?: string;
  title?: string;
}

/**
 * PlanForge Pro Vector CAD Icon Engine (100% Original MIT-Licensed Inline SVG)
 * Zero external binary icon dependencies.
 */
export const CadIcon: React.FC<CadIconProps> = ({
  name,
  size = 20,
  theme = "dark",
  className = "",
  title,
}) => {
  const fg = theme === "light" ? "#2E2E2E" : "#E8E8E8";
  const sub = theme === "light" ? "#5A5A5A" : "#B0B0B0";
  const blue = "#0083DB";
  const red = "#FF4B4B";
  const green = "#28C840";
  const yellow = "#FACC15";
  const orange = "#F97316";

  const renderGlyph = (): React.ReactNode => {
    switch (name) {
      // Carets / Chevrons / Close
      case "caret_down":
        return <polygon points="5,7 15,7 10,13" fill={fg} />;
      case "caret_up":
        return <polygon points="5,13 15,13 10,7" fill={fg} />;
      case "chevron_down":
        return <polyline points="5,7 10,12 15,7" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />;
      case "chevron_up":
        return <polyline points="5,12 10,7 15,12" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />;
      case "delete_close_cancel":
      case "tab_close":
        return (
          <g stroke={fg} strokeWidth="1.8" strokeLinecap="round">
            <line x1="5" y1="5" x2="15" y2="15" />
            <line x1="15" y1="5" x2="5" y2="15" />
          </g>
        );
      case "minus_minimize":
        return <line x1="4" y1="11" x2="16" y2="11" stroke={fg} strokeWidth="1.8" strokeLinecap="round" />;
      case "restore":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <rect x="4.5" y="6.5" width="9" height="9" />
            <path d="M7.5,6.5 V4.5 H15.5 V12.5 H13.5" />
          </g>
        );
      case "app_logo_blue":
      case "app_logo":
        return (
          <g fill="none">
            <rect x="2.5" y="2.5" width="15" height="15" rx="2.5" fill={blue} />
            <path d="M6.5,14 V6 H11 a2.5,2.5 0 0 1 0,5 H6.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="13.5" cy="13.5" r="1.4" fill="#FFFFFF" />
          </g>
        );
      case "pdf_file":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <path d="M5,3 H12 L15,6 V17 H5 Z" />
            <polyline points="12,3 12,6 15,6" />
            <rect x="6.5" y="10" width="7" height="3.5" fill={red} stroke="none" rx="0.5" />
          </g>
        );
      case "save":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <path d="M4,4 H14 L16,6 V16 H4 Z" />
            <rect x="7" y="4" width="6" height="4" stroke={blue} />
            <rect x="6.5" y="11" width="7" height="5" />
          </g>
        );
      case "combine":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="3" y="4" width="8" height="10" />
            <rect x="9" y="6" width="8" height="10" fill={blue} fillOpacity="0.2" stroke={blue} />
          </g>
        );
      case "scripting":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="14" height="12" rx="1.5" />
            <polyline points="6,8 8.5,10 6,12" stroke={blue} />
            <line x1="10.5" y1="12" x2="14" y2="12" stroke={green} />
          </g>
        );
      case "webtab_home":
        return (
          <path d="M3.5,10 L10,4 L16.5,10 M5.5,9 V16 H14.5 V9" fill="none" stroke={blue} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        );
      case "help":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <circle cx="10" cy="10" r="6.5" />
            <path d="M8,8 a2,2 0 1 1 2.8,1.8 c-0.8,0.4 -0.8,1 -0.8,1.7" stroke={blue} strokeLinecap="round" />
            <circle cx="10" cy="14" r="0.8" fill={blue} stroke="none" />
          </g>
        );
      case "print":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <path d="M6,7 V4 H14 V7" />
            <rect x="3.5" y="7" width="13" height="6" rx="1" />
            <rect x="6" y="11" width="8" height="5" fill={fg} fillOpacity="0.15" />
          </g>
        );
      case "flag":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5" strokeLinecap="round">
            <line x1="5" y1="4" x2="5" y2="16" />
            <path d="M5,4.5 H15 L13,8 L15,11.5 H5" fill={red} fillOpacity="0.3" stroke={red} />
          </g>
        );
      case "sets":
      case "forms":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="4" y="3.5" width="12" height="13" rx="1" />
            <line x1="6.5" y1="7" x2="13.5" y2="7" stroke={blue} />
            <line x1="6.5" y1="10" x2="13.5" y2="10" />
            <line x1="6.5" y1="13" x2="11" y2="13" />
          </g>
        );
      case "links":
        return (
          <g fill="none" stroke={blue} strokeWidth="1.6" strokeLinecap="round">
            <path d="M8.5,11.5 L11.5,8.5" />
            <path d="M7,13 a3,3 0 0 1 0,-4.2 L8.5,7.3 a3,3 0 0 1 4.2,0" stroke={fg} />
            <path d="M13,7 a3,3 0 0 1 0,4.2 L11.5,12.7 a3,3 0 0 1 -4.2,0" />
          </g>
        );
      case "digital_signatures":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <path d="M4,14 C6,9 8,14 10,10 C11.5,7 13,13 16,12" stroke={blue} strokeWidth="1.6" />
            <line x1="3.5" y1="16" x2="16.5" y2="16" />
          </g>
        );
      case "connected":
        return <circle cx="10" cy="10" r="4.5" fill={green} stroke="#FFFFFF" strokeWidth="1.2" />;
      case "image":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="3.5" y="4.5" width="13" height="11" rx="1" />
            <circle cx="7.5" cy="8" r="1.2" fill={yellow} stroke="none" />
            <polyline points="4.5,14.5 8.5,10.5 11.5,13 13.5,11 16,14.5" stroke={blue} />
          </g>
        );
      case "arc":
        return <path d="M4.5,15 A10.5,10.5 0 0 1 15.5,4.5" fill="none" stroke={red} strokeWidth="1.8" strokeLinecap="round" />;
      case "dimension":
        return (
          <g stroke={red} strokeWidth="1.5">
            <line x1="3.5" y1="6" x2="3.5" y2="14" />
            <line x1="16.5" y1="6" x2="16.5" y2="14" />
            <line x1="3.5" y1="10" x2="16.5" y2="10" />
          </g>
        );
      case "add":
      case "bookmarks_add":
      case "layers_add":
      case "spaces_add":
        return (
          <g stroke={green} strokeWidth="2" strokeLinecap="round">
            <line x1="10" y1="4" x2="10" y2="16" />
            <line x1="4" y1="10" x2="16" y2="10" />
          </g>
        );
      case "trash":
      case "pages_delete_pages":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <path d="M4,6 H16 M7,6 V4 H13 V6 M6,6 L7,16 H13 L14,6" />
            <line x1="9" y1="9" x2="9" y2="13" />
            <line x1="11" y1="9" x2="11" y2="13" />
          </g>
        );

      // Navigation & Selection Tools
      case "select":
        return (
          <polygon
            points="5,3 5,16 8.5,12.5 11,17 13,16 10.5,11.5 15,11.5"
            fill={fg}
            stroke="#1D1D1D"
            strokeWidth="0.8"
          />
        );
      case "select_text":
        return (
          <g stroke={blue} strokeWidth="1.8" fill="none" strokeLinecap="round">
            <line x1="7" y1="4" x2="13" y2="4" />
            <line x1="10" y1="4" x2="10" y2="16" />
            <line x1="7" y1="16" x2="13" y2="16" />
          </g>
        );
      case "pan":
        return (
          <path
            d="M7,10 V5.5 a1,1 0 0 1 2,0 V9 M9,9 V4.5 a1,1 0 0 1 2,0 V9 M11,9 V5.5 a1,1 0 0 1 2,0 V10 M13,10 V7.5 a1,1 0 0 1 2,0 V13 c0,3 -2,4.5 -5,4.5 c-2.8,0 -4.5,-1.5 -5.5,-3.8 L3.5,11.5 a1,1 0 0 1 1.6,-1.1 L7,12 Z"
            fill="none"
            stroke={fg}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        );
      case "zoom":
      case "zoom_in":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.6">
            <circle cx="8.5" cy="8.5" r="5" />
            <line x1="12.2" y1="12.2" x2="16.5" y2="16.5" strokeWidth="2" strokeLinecap="round" />
            <line x1="6.5" y1="8.5" x2="10.5" y2="8.5" stroke={blue} />
            <line x1="8.5" y1="6.5" x2="8.5" y2="10.5" stroke={blue} />
          </g>
        );
      case "zoom_out":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.6">
            <circle cx="8.5" cy="8.5" r="5" />
            <line x1="12.2" y1="12.2" x2="16.5" y2="16.5" strokeWidth="2" strokeLinecap="round" />
            <line x1="6.5" y1="8.5" x2="10.5" y2="8.5" stroke={blue} />
          </g>
        );

      // Page Navigation
      case "nav_first_page":
        return (
          <g fill={fg}>
            <rect x="4" y="5" width="2" height="10" />
            <polygon points="15,5 8,10 15,15" />
          </g>
        );
      case "nav_previous_page":
        return <polygon points="13,5 7,10 13,15" fill={fg} />;
      case "nav_next_page":
        return <polygon points="7,5 13,10 7,15" fill={fg} />;
      case "nav_last_page":
        return (
          <g fill={fg}>
            <polygon points="5,5 12,10 5,15" />
            <rect x="14" y="5" width="2" height="10" />
          </g>
        );

      // Markup Drawing Tools
      case "text_box":
        return (
          <g>
            <rect x="3" y="4" width="14" height="12" fill="none" stroke={red} strokeWidth="1.4" />
            <path d="M7,7 H13 M10,7 V13" stroke={fg} strokeWidth="1.7" fill="none" />
          </g>
        );
      case "typewriter":
        return (
          <g stroke={fg} strokeWidth="1.8" fill="none">
            <path d="M5,6 H15 M10,6 V15 M7.5,15 H12.5" />
          </g>
        );
      case "callout":
        return (
          <g fill="none" stroke={red} strokeWidth="1.5">
            <polyline points="3,15 7,9 10,9" />
            <polygon points="3,15 6,14 4,12" fill={red} />
            <rect x="10" y="5" width="7" height="7" stroke={red} />
          </g>
        );
      case "note":
      case "Comment":
        return (
          <g>
            <path d="M4,4 H16 V13 H9 L5,16 V13 H4 Z" fill={yellow} stroke={fg} strokeWidth="1.2" />
          </g>
        );
      case "cloud":
        return (
          <path
            d="M6,14 C3.5,14 3,11 5,9.5 C4.5,7 7.5,5.5 9.5,7 C11.5,5 15,6.5 14.5,9 C16.5,10 16,13.5 13.5,14 Z"
            fill="none"
            stroke={red}
            strokeWidth="1.6"
          />
        );
      case "cloud_callout":
        return (
          <g>
            <path
              d="M5,13 C3,13 2.5,10.5 4.2,9 C4,7 6.5,5.5 8.2,7 C10,5.5 12.5,6.5 12.2,9 C14,10 13.5,12.5 11.5,13 Z"
              fill="none"
              stroke={red}
              strokeWidth="1.5"
            />
            <line x1="15" y1="11" x2="15" y2="16" stroke={blue} strokeWidth="1.8" />
            <line x1="12.5" y1="13.5" x2="17.5" y2="13.5" stroke={blue} strokeWidth="1.8" />
          </g>
        );
      case "rectangle":
        return <rect x="3.5" y="5" width="13" height="10" fill="none" stroke={red} strokeWidth="1.7" />;
      case "ellipse":
        return <ellipse cx="10" cy="10" rx="6.5" ry="4.8" fill="none" stroke={red} strokeWidth="1.7" />;
      case "polygon":
        return <polygon points="10,3.5 16,8 14,15.5 6,15.5 4,8" fill="none" stroke={red} strokeWidth="1.6" />;
      case "polyline":
        return (
          <polyline
            points="3.5,14 8,6 12,12 16.5,5"
            fill="none"
            stroke={red}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case "line":
        return (
          <g stroke={red} strokeWidth="1.8">
            <line x1="4" y1="15" x2="16" y2="5" />
            <circle cx="4" cy="15" r="1.5" fill={fg} />
            <circle cx="16" cy="5" r="1.5" fill={fg} />
          </g>
        );
      case "arrow":
        return (
          <g stroke={red} strokeWidth="1.7" fill={red}>
            <line x1="4" y1="15" x2="15" y2="5" />
            <polygon points="16,4 11.5,5.5 14.5,8.5" />
          </g>
        );
      case "pen":
        return (
          <path
            d="M4,16 L7,15 L15.5,6.5 L13.5,4.5 L5,13 Z M3.5,16 C6,17 9,14 12,16"
            fill="none"
            stroke={fg}
            strokeWidth="1.4"
          />
        );
      case "highlighter":
        return (
          <g>
            <rect x="3" y="13" width="14" height="3.5" fill={yellow} />
            <path d="M7,12 L13,4 L16,6.5 L10,12 Z" fill="none" stroke={fg} strokeWidth="1.4" />
          </g>
        );
      case "advanced_text_underline":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.6">
            <path d="M6,4 V10 a4,4 0 0 0 8,0 V4" />
            <line x1="4" y1="16" x2="16" y2="16" stroke={green} strokeWidth="2" />
          </g>
        );
      case "advanced_text_strikethrough":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.6">
            <path d="M7,5 H13 M10,5 V15" />
            <line x1="4" y1="10" x2="16" y2="10" stroke={red} strokeWidth="2" />
          </g>
        );
      case "advanced_text_squiggly":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <path d="M7,4 H13 M10,4 V12" />
            <path d="M4,15 Q5.5,13 7,15 T10,15 T13,15 T16,15" stroke={orange} strokeWidth="1.6" />
          </g>
        );
      case "redaction_mark":
        return (
          <g>
            <rect x="3" y="5" width="14" height="10" fill="#18181B" stroke={red} strokeWidth="1.5" />
            <line x1="5" y1="13" x2="15" y2="7" stroke={red} strokeWidth="1.3" />
          </g>
        );
      case "stamp":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <path d="M8,6 a2,2 0 1 1 4,0 c0,2 -1,3 -1,5 H9 c0,-2 -1,-3 -1,-5 Z" />
            <rect x="4" y="11" width="12" height="3" />
            <line x1="5" y1="16" x2="15" y2="16" stroke={red} strokeWidth="2" />
          </g>
        );
      case "snapshot":
        return (
          <g fill="none" stroke={blue} strokeWidth="1.5">
            <rect x="3" y="6" width="14" height="10" rx="1.5" />
            <circle cx="10" cy="11" r="2.6" stroke={fg} />
            <path d="M7,6 L8,4 H12 L13,6" />
          </g>
        );

      // Measurement Tools
      case "measurements":
      case "measure_calibrate":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="2.5" y="6.5" width="15" height="7" rx="1" stroke={blue} />
            <line x1="5.5" y1="6.5" x2="5.5" y2="10" />
            <line x1="8.5" y1="6.5" x2="8.5" y2="11.5" />
            <line x1="11.5" y1="6.5" x2="11.5" y2="10" />
            <line x1="14.5" y1="6.5" x2="14.5" y2="11.5" />
          </g>
        );
      case "measure_length":
        return (
          <g stroke={red} strokeWidth="1.5" fill={red}>
            <line x1="3.5" y1="5" x2="3.5" y2="15" />
            <line x1="16.5" y1="5" x2="16.5" y2="15" />
            <line x1="4.5" y1="10" x2="15.5" y2="10" />
            <polygon points="3.5,10 6.5,8.2 6.5,11.8" />
            <polygon points="16.5,10 13.5,8.2 13.5,11.8" />
          </g>
        );
      case "measure_polylength":
        return (
          <g stroke={red} strokeWidth="1.6" fill="none">
            <polyline points="3.5,14 8,6 13,12 16.5,6" />
            <circle cx="3.5" cy="14" r="1.5" fill={red} />
            <circle cx="8" cy="6" r="1.5" fill={red} />
            <circle cx="13" cy="12" r="1.5" fill={red} />
            <circle cx="16.5" cy="6" r="1.5" fill={red} />
          </g>
        );
      case "measure_perimeter":
        return (
          <g stroke={red} strokeWidth="1.5" fill="none">
            <path d="M4,5 H16 V15 H4" strokeDasharray="3,1.5" />
            <line x1="4" y1="5" x2="4" y2="15" stroke={blue} strokeWidth="1.8" />
          </g>
        );
      case "measure_area":
        return (
          <g>
            <rect x="3.5" y="4.5" width="13" height="11" fill={red} fillOpacity="0.22" stroke={red} strokeWidth="1.6" />
            <line x1="6" y1="15" x2="15" y2="6" stroke={red} strokeWidth="1" strokeOpacity="0.6" />
          </g>
        );
      case "measure_volume":
        return (
          <g fill="none" stroke={red} strokeWidth="1.4">
            <rect x="3.5" y="7.5" width="9" height="8" fill={red} fillOpacity="0.18" />
            <path d="M3.5,7.5 L7.5,4 H16.5 V12 L12.5,15.5" />
            <line x1="12.5" y1="7.5" x2="16.5" y2="4" />
          </g>
        );
      case "measure_count":
        return (
          <g>
            <circle cx="10" cy="10" r="6" fill={orange} stroke="#FFFFFF" strokeWidth="1.2" />
            <path d="M7.5,10 L9.5,12 L13,8" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case "measure_angle":
        return (
          <g fill="none" stroke={red} strokeWidth="1.6">
            <polyline points="15,5 4,15 16,15" />
            <path d="M11,15 A7,7 0 0 0 9,9.5" stroke={blue} strokeWidth="1.4" />
          </g>
        );
      case "measure_center_radius":
      case "measure_3_point_radius":
        return (
          <g fill="none" stroke={red} strokeWidth="1.5">
            <circle cx="10" cy="10" r="6" />
            <line x1="10" y1="10" x2="15.5" y2="7.5" stroke={blue} strokeWidth="1.6" />
            <circle cx="10" cy="10" r="1.3" fill={fg} />
          </g>
        );
      case "measure_diameter":
        return (
          <g fill="none" stroke={red} strokeWidth="1.5">
            <circle cx="10" cy="10" r="6" />
            <line x1="4.5" y1="12.5" x2="15.5" y2="7.5" stroke={blue} strokeWidth="1.6" />
          </g>
        );
      case "measure_cutout_polygon":
        return (
          <g fill="none">
            <rect x="3" y="4" width="14" height="12" stroke={fg} strokeWidth="1.3" />
            <rect x="7" y="7.5" width="6" height="5" stroke={red} strokeWidth="1.5" strokeDasharray="2,1.5" />
          </g>
        );
      case "flood_fill":
        return (
          <g fill="none" stroke={blue} strokeWidth="1.5">
            <path d="M5,11 L10,5 L14,9 L9,15 Z" fill={blue} fillOpacity="0.25" />
            <path d="M14.5,11.5 C16,13 16,15.5 14.5,15.5 C13,15.5 13,13 14.5,11.5 Z" fill={blue} />
          </g>
        );

      // Dock Panel Tabs & File Icons
      case "tool_library":
      case "add_to_my_tools":
      case "tool_library_mode_symbol":
      case "tool_library_mode_properties":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="3" y="7" width="14" height="9" rx="1" />
            <path d="M7,7 V5 H13 V7" stroke={blue} />
            <line x1="3" y1="11" x2="17" y2="11" />
          </g>
        );
      case "thumbnails":
      case "thumbnails_show_page_label":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="3" y="3" width="6" height="6" />
            <rect x="11" y="3" width="6" height="6" />
            <rect x="3" y="11" width="6" height="6" />
            <rect x="11" y="11" width="6" height="6" stroke={blue} />
          </g>
        );
      case "file_access":
      case "file_access_recents":
      case "file_access_local":
      case "file_access_pin":
      case "open":
        return (
          <path
            d="M3,5 H8 L10,7 H17 V15 H3 Z"
            fill={blue}
            fillOpacity="0.2"
            stroke={fg}
            strokeWidth="1.4"
          />
        );
      case "bookmarks":
      case "bookmarks_create":
        return (
          <path
            d="M5,3.5 H15 V16.5 L10,12.5 L5,16.5 Z"
            fill={blue}
            fillOpacity="0.22"
            stroke={fg}
            strokeWidth="1.5"
          />
        );
      case "layers":
      case "layers_markup_layer":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <polygon points="10,3.5 17,7.5 10,11.5 3,7.5" stroke={blue} />
            <polyline points="3,10.5 10,14.5 17,10.5" />
            <polyline points="3,13.5 10,17.5 17,13.5" />
          </g>
        );
      case "spaces":
      case "spaces_highlight":
        return (
          <g fill="none" stroke={blue} strokeWidth="1.5">
            <rect x="3.5" y="4.5" width="13" height="11" strokeDasharray="3,2" fill={blue} fillOpacity="0.15" />
            <circle cx="10" cy="10" r="1.8" fill={fg} />
          </g>
        );
      case "properties":
      case "settings":
      case "preferences":
      case "profile":
      case "mode_markup":
      case "system_administrator":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <circle cx="10" cy="10" r="3" stroke={blue} />
            <path d="M10,3 V5 M10,15 V17 M3,10 H5 M15,10 H17 M5,5 L6.5,6.5 M13.5,13.5 L15,15 M15,5 L13.5,6.5 M6.5,13.5 L5,15" />
          </g>
        );
      case "collaborate":
      case "collaborate_session":
      case "collaborate_filter":
      case "collaborate_settings":
        return (
          <g fill="none" stroke={blue} strokeWidth="1.5">
            <circle cx="7.5" cy="7.5" r="2.5" stroke={fg} />
            <path d="M3.5,15 c0,-2.5 2,-4 4,-4 s4,1.5 4,4" stroke={fg} />
            <circle cx="13.5" cy="8.5" r="2" />
            <path d="M11.5,15 c0.4,-1.8 1.6,-3 3.5,-3" />
          </g>
        );
      case "search":
      case "search_text":
      case "search_visual":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.6">
            <circle cx="8.5" cy="8.5" r="4.8" />
            <line x1="12" y1="12" x2="16.5" y2="16.5" stroke={blue} strokeWidth="2" strokeLinecap="round" />
          </g>
        );

      // Properties Bar & Alignment Icons
      case "line_color":
        return (
          <g>
            <path d="M5,12 L13,4 L16,7 L8,15 H5 Z" fill="none" stroke={fg} strokeWidth="1.4" />
            <rect x="3" y="16" width="14" height="2.5" fill={red} />
          </g>
        );
      case "fill_color":
        return (
          <g>
            <path d="M6,9 L11,4 L15,8 L10,13 Z" fill={blue} fillOpacity="0.4" stroke={fg} strokeWidth="1.4" />
            <rect x="3" y="16" width="14" height="2.5" fill={blue} />
          </g>
        );
      case "line_width":
        return (
          <g stroke={fg}>
            <line x1="3" y1="5" x2="17" y2="5" strokeWidth="1" />
            <line x1="3" y1="10" x2="17" y2="10" strokeWidth="2" />
            <line x1="3" y1="15" x2="17" y2="15" strokeWidth="3.2" stroke={blue} />
          </g>
        );
      case "line_style":
        return (
          <g stroke={fg} strokeWidth="1.6">
            <line x1="3" y1="6" x2="17" y2="6" />
            <line x1="3" y1="10" x2="17" y2="10" strokeDasharray="4,2" stroke={blue} />
            <line x1="3" y1="14" x2="17" y2="14" strokeDasharray="1.5,2" />
          </g>
        );
      case "opacity":
        return (
          <g stroke={fg} strokeWidth="1.2">
            <rect x="4" y="4" width="6" height="6" fill={fg} />
            <rect x="10" y="4" width="6" height="6" fill={sub} fillOpacity="0.35" />
            <rect x="4" y="10" width="6" height="6" fill={sub} fillOpacity="0.35" />
            <rect x="10" y="10" width="6" height="6" fill={fg} />
          </g>
        );
      case "hatch":
        return (
          <g stroke={blue} strokeWidth="1.2" fill="none">
            <rect x="3.5" y="3.5" width="13" height="13" stroke={fg} />
            <line x1="4" y1="9" x2="9" y2="4" />
            <line x1="4" y1="15" x2="15" y2="4" />
            <line x1="9" y1="16" x2="16" y2="9" />
          </g>
        );
      case "align_left":
        return (
          <g fill={fg}>
            <rect x="3" y="3" width="1.6" height="14" fill={blue} />
            <rect x="6" y="5" width="10" height="3.5" />
            <rect x="6" y="11" width="7" height="3.5" />
          </g>
        );
      case "align_center":
        return (
          <g fill={fg}>
            <rect x="9.2" y="3" width="1.6" height="14" fill={blue} />
            <rect x="4" y="5" width="12" height="3.5" />
            <rect x="6" y="11" width="8" height="3.5" />
          </g>
        );
      case "align_right":
        return (
          <g fill={fg}>
            <rect x="15.4" y="3" width="1.6" height="14" fill={blue} />
            <rect x="4" y="5" width="10" height="3.5" />
            <rect x="7" y="11" width="7" height="3.5" />
          </g>
        );
      case "align_top":
        return (
          <g fill={fg}>
            <rect x="3" y="3" width="14" height="1.6" fill={blue} />
            <rect x="5" y="6" width="3.5" height="10" />
            <rect x="11" y="6" width="3.5" height="7" />
          </g>
        );
      case "align_middle":
        return (
          <g fill={fg}>
            <rect x="3" y="9.2" width="14" height="1.6" fill={blue} />
            <rect x="5" y="4" width="3.5" height="12" />
            <rect x="11" y="6" width="3.5" height="8" />
          </g>
        );
      case "align_bottom":
        return (
          <g fill={fg}>
            <rect x="3" y="15.4" width="14" height="1.6" fill={blue} />
            <rect x="5" y="4" width="3.5" height="10" />
            <rect x="11" y="7" width="3.5" height="7" />
          </g>
        );
      case "flip_horizontally":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <line x1="10" y1="3" x2="10" y2="17" stroke={blue} strokeDasharray="2,1.5" />
            <polygon points="3,14 8,6 8,14" fill={fg} />
            <polygon points="17,14 12,6 12,14" />
          </g>
        );
      case "flip_vertically":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <line x1="3" y1="10" x2="17" y2="10" stroke={blue} strokeDasharray="2,1.5" />
            <polygon points="6,3 14,8 6,8" fill={fg} />
            <polygon points="6,17 14,12 6,12" />
          </g>
        );
      case "lock":
      case "lock_blue":
        return (
          <g fill="none" stroke={name === "lock_blue" ? blue : fg} strokeWidth="1.5">
            <rect x="5" y="9" width="10" height="7" rx="1" />
            <path d="M7,9 V6.5 a3,3 0 0 1 6,0 V9" />
          </g>
        );
      case "unlock":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <rect x="5" y="9" width="10" height="7" rx="1" />
            <path d="M7,9 V6 a3,3 0 0 1 5.5,-1.5" />
          </g>
        );
      case "copy":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="4" y="4" width="8" height="9" />
            <rect x="8" y="7" width="8" height="9" fill="#2E2E2E" stroke={blue} />
          </g>
        );

      // Markups List & Status Bar Icons
      case "markups_list":
      case "markups_list_columns":
      case "markups_list_summary":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="3" y="4" width="14" height="12" />
            <line x1="3" y1="8" x2="17" y2="8" stroke={blue} />
            <line x1="8" y1="8" x2="8" y2="16" />
          </g>
        );
      case "markups_list_checkmark":
        return <polyline points="4,10 8,14 16,6" fill="none" stroke={green} strokeWidth="2" strokeLinecap="round" />;
      case "markups_list_status":
        return (
          <g fill="none" stroke={blue} strokeWidth="1.5">
            <circle cx="10" cy="10" r="6" />
            <polyline points="7,10 9.2,12.2 13.5,7.8" stroke={green} />
          </g>
        );
      case "markups_list_reply":
        return <path d="M8,6 L4,10 L8,14 M4,10 H13 a3,3 0 0 1 3,3 V15" fill="none" stroke={fg} strokeWidth="1.6" />;
      case "filter":
        return <polygon points="3,4 17,4 11.5,10.5 11.5,16 8.5,14.5 8.5,10.5" fill="none" stroke={fg} strokeWidth="1.5" />;
      case "export":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <path d="M4,12 V16 H16 V12" />
            <path d="M10,12 V4 M7,7 L10,4 L13,7" stroke={blue} />
          </g>
        );
      case "import":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <path d="M4,12 V16 H16 V12" />
            <path d="M10,4 V12 M7,9 L10,12 L13,9" stroke={green} />
          </g>
        );
      case "show_grid":
      case "snap_to_grid":
        return (
          <g stroke={name === "snap_to_grid" ? blue : fg} strokeWidth="1.2">
            <line x1="6" y1="3" x2="6" y2="17" />
            <line x1="14" y1="3" x2="14" y2="17" />
            <line x1="3" y1="6" x2="17" y2="6" />
            <line x1="3" y1="14" x2="17" y2="14" />
          </g>
        );
      case "snap_to_content":
      case "snap_to_markup":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <path d="M6,4 V10 a4,4 0 0 0 8,0 V4" />
            <line x1="6" y1="4" x2="6" y2="6.5" stroke={red} strokeWidth="2.2" />
            <line x1="14" y1="4" x2="14" y2="6.5" stroke={red} strokeWidth="2.2" />
          </g>
        );
      case "dimmer_on":
      case "dimmer_off":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.5">
            <circle cx="10" cy="10" r="4" stroke={name === "dimmer_on" ? yellow : fg} />
            <path d="M10,3 V4.5 M10,15.5 V17 M3,10 H4.5 M15.5,10 H17" />
          </g>
        );
      case "reuse":
      case "sync_views":
        return (
          <g fill="none" stroke={blue} strokeWidth="1.5">
            <path d="M4,10 a6,6 0 0 1 10.5,-4 M16,10 a6,6 0 0 1 -10.5,4" />
            <polyline points="12,4 15,6 13,8" />
          </g>
        );
      case "eye":
      case "show":
      case "markups_list_hide_markups":
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <path d="M2.5,10 C5,6 15,6 17.5,10 C15,14 5,14 2.5,10 Z" />
            <circle cx="10" cy="10" r="2.2" fill={blue} />
          </g>
        );
      case "eye_off":
      case "hide":
        return (
          <g fill="none" stroke={sub} strokeWidth="1.4">
            <path d="M2.5,10 C5,6 15,6 17.5,10 C15,14 5,14 2.5,10 Z" />
            <line x1="4" y1="16" x2="16" y2="4" stroke={red} strokeWidth="1.6" />
          </g>
        );
      default:
        // Clean geometric CAD glyph fallback
        return (
          <g fill="none" stroke={fg} strokeWidth="1.4">
            <rect x="3.5" y="3.5" width="13" height="13" rx="1.5" />
            <line x1="6.5" y1="10" x2="13.5" y2="10" stroke={blue} />
          </g>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-label={title || name}
      className={`inline-block select-none shrink-0 ${className}`}
    >
      {title && <title>{title}</title>}
      {renderGlyph()}
    </svg>
  );
};
