import { Button, Checkbox, Popover, Select, TextInput } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import type { OnLeave } from './storage';

/** Asks what to do with edits before another team takes their place. Escape keeps the team. */
export function AskSave(props: {
  name: string;
  onAnswer: (save: boolean, remember: boolean) => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [remember, setRemember] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="help ask" aria-labelledby="ask-title" onClose={props.onCancel}>
      <h2 id="ask-title">Save your changes?</h2>
      <p>You edited sets in “{props.name}”. Leaving it without saving loses those edits.</p>
      <Checkbox
        label="Remember my choice"
        checked={remember}
        onChange={(e) => setRemember(e.currentTarget.checked)}
      />
      <div className="ask-buttons">
        <Button onClick={() => props.onAnswer(true, remember)}>Save</Button>
        <Button variant="default" onClick={() => props.onAnswer(false, remember)}>
          Don’t save
        </Button>
        <Button variant="default" onClick={props.onCancel}>
          Cancel
        </Button>
      </div>
    </dialog>
  );
}

const CHOICES: { value: OnLeave; label: string }[] = [
  { value: 'ask', label: 'Ask me' },
  { value: 'save', label: 'Save them' },
  { value: 'drop', label: 'Don’t save them' },
];

function Options(props: {
  name: string;
  onLeave: OnLeave;
  setOnLeave: (choice: OnLeave) => void;
  /** Returns false when the name can't be used. */
  onRename: (name: string) => boolean;
  onDelete: () => void;
  close: () => void;
}) {
  const [name, setName] = useState(props.name);
  const [error, setError] = useState('');
  return (
    <form
      className="team-options"
      onSubmit={(e) => {
        e.preventDefault();
        if (props.onRename(name)) props.close();
        else setError(name.trim() ? 'Another team has that name.' : 'Enter a name.');
      }}
    >
      <TextInput
        label="Team name"
        value={name}
        error={error}
        onChange={(e) => {
          setName(e.currentTarget.value);
          setError('');
        }}
      />
      <div className="ask-buttons">
        <Button type="submit" disabled={name === props.name}>
          Rename
        </Button>
        <Button
          variant="default"
          onClick={() => {
            if (!confirm(`Delete “${props.name}” and its sets? This cannot be undone.`)) return;
            props.close();
            props.onDelete();
          }}
        >
          Delete team
        </Button>
      </div>
      <Select
        label="Edits when you leave a team"
        data={CHOICES}
        value={props.onLeave}
        allowDeselect={false}
        comboboxProps={{ withinPortal: false }}
        onChange={(v) => props.setOnLeave(v as OnLeave)}
      />
    </form>
  );
}

export function TeamOptions(
  props: Omit<Parameters<typeof Options>[0], 'close' | 'name'> & {
    name?: string;
  },
) {
  const { name } = props;
  const [opened, setOpened] = useState(false);
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      width={280}
      position="bottom-end"
      trapFocus
      returnFocus
      transitionProps={{ duration: 0 }}
    >
      <Popover.Target>
        <Button
          size="xs"
          px={8}
          variant="default"
          aria-label="Team options"
          title="Rename or delete this team"
          disabled={!name}
          onClick={() => setOpened((o) => !o)}
        >
          •••
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        {name && <Options key={name} {...props} name={name} close={() => setOpened(false)} />}
      </Popover.Dropdown>
    </Popover>
  );
}
