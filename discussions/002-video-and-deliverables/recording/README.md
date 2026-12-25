# Recording the 12:34 cut

Open your HTML file in Studio locally in Chrome. Keep the MP4 clips beside it.
See [MULAI.txt](MULAI.txt) for the speaker list and [Voiceover.md](Voiceover.md)
for the timed script. The two-minute demo is already included in the master.

## Assembly from a repository checkout

The editor keeps Film-SFX.mp4 and all 18 WAV files locally. Place the master
in this directory and the WAVs in Voices, including Zafran-06 and Zafran-09.
From the repository root, prepare the other inputs with these commands.

```sh
d=discussions/002-video-and-deliverables/recording
mkdir -p "$d/Voices"
git archive --format=zip -o "$d/Implementation.zip" HEAD brain-shift
cp brain-shift/report.pdf "$d/report.pdf"
```

Check Group.txt, then run Assemble.command on macOS. Review the mix before submission.
