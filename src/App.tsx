import React, { useEffect, useRef, useState } from 'react';
import { Midi } from '@tonejs/midi';
import * as Vex from 'vexflow';

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingTime, setLoadingTime] = useState(0);
  const [result, setResult] = useState<any>(null);
  const [midi, setMidi] = useState<Midi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadingInterval = useRef<number | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFile(e.target.files[0]);
    }
  };

  useEffect(() => {
    return () => {
      if (loadingInterval.current) {
        window.clearInterval(loadingInterval.current);
      }
    };
  }, []);

  const startLoadingTimer = () => {
    setLoadingTime(0);
    if (loadingInterval.current) {
      window.clearInterval(loadingInterval.current);
    }
    loadingInterval.current = window.setInterval(() => {
      setLoadingTime((prev) => prev + 1);
    }, 1000);
  };

  const stopLoadingTimer = () => {
    if (loadingInterval.current) {
      window.clearInterval(loadingInterval.current);
      loadingInterval.current = null;
    }
  };

  const handleSubmit = async () => {
    if (!file) return;

    setLoading(true);
    startLoadingTimer();
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://45.157.162.128:8000/transcribe', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      setResult(data);
      setError(null);

      // Load MIDI and save it to state so canvas exists before drawing.
      if (data.midi_url) {
        const midiResponse = await fetch(`http://45.157.162.128:8000${data.midi_url}`);
        const arrayBuffer = await midiResponse.arrayBuffer();
        const midi = new Midi(arrayBuffer);
        setMidi(midi);
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      setError(`Ошибка загрузки: ${errorMsg}`);
      console.error(error);
    } finally {
      setLoading(false);
      stopLoadingTimer();
    }
  };

  useEffect(() => {
    if (midi && canvasRef.current) {
      renderMidiToCanvas(midi);
    }
  }, [midi]);

  const renderMidiToCanvas = (midi: Midi) => {
    try {
      if (!canvasRef.current) {
        console.error('Canvas ref is null');
        setError('Canvas элемент не найден');
        return;
      }

      const width = 800;
      const height = 250;
      canvasRef.current.width = width;
      canvasRef.current.height = height;

      const VF = Vex.Flow;
      const renderer = new VF.Renderer(canvasRef.current, VF.Renderer.Backends.CANVAS);
      renderer.resize(width, height);

      const context = renderer.getContext();
      
      // Clear canvas with white background
      context.setFillStyle('#ffffff');
      context.fillRect(0, 0, width, height);
      
      // Set drawing colors for visible output
      context.setStrokeStyle('#000000');
      context.setFillStyle('#000000');
      context.setLineWidth(1.5);

      // Draw stave with more horizontal space
      const stave = new VF.Stave(30, 80, 750);
      stave.addClef('treble').addTimeSignature('4/4');
      stave.setContext(context).draw();

      // Get first track with notes
      const track = midi.tracks.find((t) => t.notes.length > 0);
      if (!track || track.notes.length === 0) {
        setError('MIDI не содержит нот');
        return;
      }

      // Create notes array - simplified version
      const noteKeys = track.notes.slice(0, 4).map((note) => {
        // note.name contains full note with octave like "E3", "C#4"
        let noteName = String(note.name).toLowerCase();
        let octaveNum = note.octave;
        
        // Extract note name and octave: "e3" -> name="e", octave=3
        const nameMatch = noteName.match(/^([a-g][#b]?)(\d+)?$/);
        if (nameMatch) {
          noteName = nameMatch[1];
          if (nameMatch[2]) {
            octaveNum = parseInt(nameMatch[2], 10);
          }
        }
        
        // VexFlow format: "c/4"
        const noteKey = `${noteName}/${octaveNum}`;
        return noteKey;
      });

      const notes = noteKeys.map((key) => {
        return new VF.StaveNote({
          clef: 'treble',
          keys: [key],
          duration: 'q',
        });
      });

      if (notes.length === 0) {
        setError('Не удалось создать ноты из MIDI данных');
        return;
      }

      // Create voice and add notes
      const voice = new VF.Voice({
        num_beats: 4,
        beat_value: 4,
      });

      voice.addTickables(notes);

      // Format and draw
      new VF.Formatter().joinVoices([voice]).format([voice], 380);
      voice.draw(context, stave);
      setError(null);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('Error rendering MIDI:', error);
      setError(`Ошибка: ${errorMsg}`);
    }
  };
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-400 via-pink-500 to-red-500 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl p-8 max-w-md w-full">
        <h1 className="text-4xl font-bold text-center mb-8 text-gray-800">Эхо</h1>
        <div className="space-y-4">
          <input
            type="file"
            accept="audio/*"
            onChange={handleFileChange}
            className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button
            onClick={handleSubmit}
            disabled={!file || loading}
            className="w-full bg-purple-600 text-white py-3 rounded-lg hover:bg-purple-700 disabled:opacity-50 transition duration-300"
          >
            {loading ? 'Обработка...' : 'Загрузить и транскрибировать'}
          </button>
          {loading && (
            <div className="mt-4">
              <div className="flex items-center justify-center space-x-3">
                <span className="w-3 h-3 rounded-full bg-purple-600 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-3 h-3 rounded-full bg-purple-600 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-3 h-3 rounded-full bg-purple-600 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
              <p className="mt-3 text-center text-gray-600">
                Пожалуйста, подождите, это может занять время...
              </p>
              <p className="mt-1 text-center text-sm text-gray-500">
                Время: {loadingTime}s
              </p>
            </div>
          )}
          {error && (
            <div className="mt-4 p-3 bg-red-100 border border-red-400 rounded-lg">
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}
        </div>
        {result && (
          <div className="mt-8 space-y-4">
            <a
              href={`http://45.157.162.128:8000${result.midi_url}`}
              download
              className="block w-full bg-green-600 text-white py-3 rounded-lg text-center hover:bg-green-700 transition duration-300"
            >
              Скачать MIDI
            </a>
            <canvas ref={canvasRef} width="420" height="120" className="border border-gray-300 rounded-lg bg-white" style={{ display: 'block', backgroundColor: '#ffffff' }}></canvas>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;