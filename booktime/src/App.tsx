import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import Layout from './components/Layout';
import Home from './pages/Home';
import Search from './pages/Search';
import BookDetail from './pages/BookDetail';
import ReadingMode from './pages/ReadingMode';
import AudioPlayer from './pages/AudioPlayer';
import MyLibrary from './pages/MyLibrary';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import ParentalControls from './pages/ParentalControls';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<Search />} />
            <Route path="/book/:id" element={<BookDetail />} />
            <Route path="/read/:id" element={<ReadingMode />} />
            <Route path="/listen/:id" element={<AudioPlayer />} />
            <Route path="/library" element={<MyLibrary />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/parental-controls" element={<ParentalControls />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AppProvider>
  );
}
