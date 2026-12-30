import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, Image as ImageIcon, PawPrint } from "lucide-react";
import { ANIMAL, AVATARS, type AvatarKey } from "../../shared/model";
import { nameList } from "../../shared/stats";
import { useMe, type SaveResult } from "../data/family";
import { PictureProblem, firstCrop, makePicture, openPhoto, type Crop } from "../lib/picture";
import { closeSheet } from "../lib/router";
import { Avatar } from "../ui/Avatar";
import { Cropper } from "../ui/Cropper";
import { Button } from "../ui/parts";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";

/** How long before a slow save is explained. */
const SLOW_MS = 5000;

const problemWith = (error: unknown): string =>
  error instanceof PictureProblem ? error.message : "That picture could not be used. Try another one.";

/** A photo, a picture or an animal: whatever the family will spot you by. */
export function PictureSheet() {
  const { me, participants, savePicture, chooseAnimal } = useMe();
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [animals, setAnimals] = useState(false);
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const start = (): void => {
    setPhoto(null);
    setCrop(null);
    setAnimals(false);
    setProblem(null);
  };

  const open = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    setOpening(true);
    setProblem(null);
    try {
      const opened = await openPhoto(file);
      setCrop(firstCrop(opened));
      setPhoto(opened);
    } catch (error) {
      setProblem(problemWith(error));
    } finally {
      setOpening(false);
      // So choosing the same one again counts as choosing.
      event.target.value = "";
    }
  };

  const save = async (work: () => Promise<SaveResult>): Promise<void> => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    const patience = setTimeout(() => setSlow(true), SLOW_MS);
    let result: SaveResult;
    try {
      result = await work();
    } catch (error) {
      result = { state: "refused", message: problemWith(error) };
    }
    clearTimeout(patience);
    setSlow(false);
    setSaving(false);
    if (result.state === "saved") {
      toast("saved", "Picture saved");
      if (here.current) closeSheet();
      return;
    }
    const why = result.state === "refused" ? result.message : "Not saved. There is no connection. Your picture has not changed. Try again when you are back online.";
    if (here.current) setProblem(why);
    else toast("problem", "Picture not saved", "It has not changed.");
  };

  const said = (
    <>
      {slow && <p className="form-notice" role="status">Still sending. Your old picture stays until this one is saved.</p>}
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );

  if (photo && crop) {
    return (
      <Sheet
        title="Move and zoom"
        foot={
          <>
            {said}
            <Button onClick={() => void save(async () => savePicture(await makePicture(photo, crop)))} disabled={saving} aria-busy={saving}>
              {saving ? "Saving" : "Save picture"}
            </Button>
            <Button kind="text" onClick={start} disabled={saving}>
              Choose another
            </Button>
          </>
        }
      >
        <Cropper photo={photo} crop={crop} onChange={(change) => setCrop((c) => c && change(c))} />
        <p className="aside picture-tip">Fill the circle with your face, so you are easy to spot.</p>
      </Sheet>
    );
  }

  if (animals) {
    const others = (animal: AvatarKey): string => nameList(participants.filter((p) => p.id !== me.id && !p.picture && p.avatar === animal).map((p) => p.name), participants.length);
    return (
      <Sheet
        title="Choose an animal"
        foot={
          <>
            {said}
            <Button kind="text" onClick={start} disabled={saving}>
              Back
            </Button>
          </>
        }
      >
        <ul className="profiles animals">
          {AVATARS.map((animal) => (
            <li key={animal}>
              <button type="button" aria-pressed={!me.picture && me.avatar === animal} disabled={saving} onClick={() => void save(() => chooseAnimal(animal))}>
                <Avatar person={{ ...me, avatar: animal, picture: null }} size={76} done={!me.picture && me.avatar === animal} />
                <span>
                  {ANIMAL[animal]}
                  {others(animal) && <small>{others(animal)}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    );
  }

  return (
    <Sheet title="My picture">
      <div className="picture-now">
        <Avatar person={me} size={132} />
      </div>
      {said}
      <ul className="menu picture-ways" aria-busy={opening}>
        <li>
          <button type="button" disabled={opening} onClick={() => camera.current?.click()}>
            <Camera size={26} aria-hidden="true" />
            <span>Take a photo</span>
          </button>
        </li>
        <li>
          <button type="button" disabled={opening} onClick={() => library.current?.click()}>
            <ImageIcon size={26} aria-hidden="true" />
            <span>{opening ? "Opening your picture" : "Choose a photo"}</span>
          </button>
        </li>
        <li>
          <button
            type="button"
            disabled={opening}
            onClick={() => {
              setProblem(null);
              setAnimals(true);
            }}
          >
            <PawPrint size={26} aria-hidden="true" />
            <span>Choose an animal</span>
          </button>
        </li>
      </ul>
      <p className="aside picture-tip">Only phones with the family link can see it.</p>
      {/* The phone's own camera and photo library. The app itself never asks for either. */}
      <input ref={camera} type="file" accept="image/*" capture="user" hidden onChange={(e) => void open(e)} />
      <input ref={library} type="file" accept="image/*" hidden onChange={(e) => void open(e)} />
    </Sheet>
  );
}
