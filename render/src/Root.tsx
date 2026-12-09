import React from 'react';
import { CalculateMetadataFunction, Composition, Still } from 'remotion';
import { Main, TimelineProps } from './Main';
import { Thumbnail } from './Thumbnail';
import { DEFAULT_BRAND } from './theme';

const DEFAULT_TIMELINE: TimelineProps = {
  id: 'default-preview',
  format: 'short',
  fps: 30,
  width: 1080,
  height: 1920,
  duration: 10,
  frames: 300,
  title: 'How DNS Works',
  brand: {
    bg0: DEFAULT_BRAND.bg0,
    bg1: DEFAULT_BRAND.bg1,
    cyan: DEFAULT_BRAND.cyan,
    blue: DEFAULT_BRAND.blue,
    violet: DEFAULT_BRAND.violet,
    amber: DEFAULT_BRAND.amber,
    ink: DEFAULT_BRAND.ink,
    mute: DEFAULT_BRAND.mute,
  },
  hook_text: null,
  end_text: null,
  scenes: {
    dns: {
      kind: 'network',
      nodes: ['browser', 'resolver', 'root', 'com', 'ns'],
      show_all: true,
    },
  },
  chapters: [],
  lines: [
    {
      i: 0,
      start: 0,
      end: 5,
      text: 'Your browser asks a DNS resolver.',
      words: [
        [0, 0.8, 'Your'],
        [0.8, 1.8, 'browser'],
        [1.8, 2.8, 'asks'],
        [2.8, 4.0, 'DNS'],
      ],
      scene: 'dns',
      do: ['packet: browser -> resolver'],
    },
    {
      i: 1,
      start: 5,
      end: 10,
      text: 'The resolver queries root, com, and ns.',
      words: [
        [5, 6, 'Resolver'],
        [6, 7.5, 'queries'],
        [7.5, 9, 'root'],
      ],
      scene: 'dns',
      do: [
        'packet: resolver -> root',
        'packet: resolver -> com',
        'packet: resolver -> ns',
        'packet: resolver -> browser label=IP',
      ],
    },
  ],
};

const calculateMainMetadata: CalculateMetadataFunction<TimelineProps> = ({
  props,
}) => {
  const fps = typeof props.fps === 'number' && props.fps > 0 ? props.fps : 30;
  const width =
    typeof props.width === 'number' && props.width > 0 ? props.width : 1080;
  const height =
    typeof props.height === 'number' && props.height > 0 ? props.height : 1920;
  const frames =
    typeof props.frames === 'number' && props.frames > 0
      ? Math.round(props.frames)
      : Math.max(1, Math.round((props.duration || 10) * fps));

  return {
    fps,
    width,
    height,
    durationInFrames: frames,
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Main"
        component={Main}
        fps={30}
        width={1080}
        height={1920}
        durationInFrames={300}
        defaultProps={DEFAULT_TIMELINE}
        calculateMetadata={calculateMainMetadata}
      />
      <Still
        id="Thumbnail"
        component={Thumbnail}
        width={1280}
        height={720}
        defaultProps={DEFAULT_TIMELINE}
      />
    </>
  );
};
