import React from 'react';
import { TOPIC_ICON } from '@/config/topicIconMap';
import { Layers, Users, Home, Compass, GraduationCap, Trees, Cpu, Sparkles, TrendingUp, Shirt, HeartPulse, Briefcase, CloudSun, Smile, MapPin, Palette, ShoppingBag, Laptop, Lightbulb, Building, Newspaper, Plane, Trophy, Utensils, Brain, ShieldCheck, Camera, Globe, Heart, Coins, Film, Activity, CloudRain, AlertTriangle, HeartHandshake, Scale, Hash, Clock, Footprints, MessageCircle, Hand, Zap, Sun, BookOpen, Star, Award, FolderHeart } from 'lucide-react';

/** Biểu tượng chủ đề theo tên lưu trong dữ liệu */
export const renderTopicIcon = (iconName: string, className = 'h-5 w-5') => {
  switch (iconName) {
    case 'Users': return <Users className={className} />;
    case 'Home': return <Home className={className} />;
    case 'Compass': return <Compass className={className} />;
    case 'GraduationCap': return <GraduationCap className={className} />;
    case 'Trees': return <Trees className={className} />;
    case 'Cpu': return <Cpu className={className} />;
    case 'Sparkles': return <Sparkles className={className} />;
    case 'TrendingUp': return <TrendingUp className={className} />;
    case 'Shirt': return <Shirt className={className} />;
    case 'HeartPulse': return <HeartPulse className={className} />;
    case 'Briefcase': return <Briefcase className={className} />;
    case 'CloudSun': return <CloudSun className={className} />;
    case 'Smile': return <Smile className={className} />;
    case 'MapPin': return <MapPin className={className} />;
    case 'Palette': return <Palette className={className} />;
    case 'ShoppingBag': return <ShoppingBag className={className} />;
    case 'Laptop': return <Laptop className={className} />;
    case 'Lightbulb': return <Lightbulb className={className} />;
    case 'Building': return <Building className={className} />;
    case 'Newspaper': return <Newspaper className={className} />;
    case 'Plane': return <Plane className={className} />;
    case 'Trophy': return <Trophy className={className} />;
    case 'Utensils': return <Utensils className={className} />;
    case 'Brain': return <Brain className={className} />;
    case 'ShieldCheck': return <ShieldCheck className={className} />;
    case 'Camera': return <Camera className={className} />;
    case 'Globe': return <Globe className={className} />;
    case 'Heart': return <Heart className={className} />;
    case 'Coins': return <Coins className={className} />;
    case 'Film': return <Film className={className} />;
    case 'Activity': return <Activity className={className} />;
    case 'CloudRain': return <CloudRain className={className} />;
    case 'AlertTriangle': return <AlertTriangle className={className} />;
    case 'HeartHandshake': return <HeartHandshake className={className} />;
    case 'Scale': return <Scale className={className} />;
    case 'Hash': return <Hash className={className} />;
    case 'Clock': return <Clock className={className} />;
    case 'Footprints': return <Footprints className={className} />;
    case 'MessageCircle': return <MessageCircle className={className} />;
    case 'Hand': return <Hand className={className} />;
    case 'Zap': return <Zap className={className} />;
    case 'Sun': return <Sun className={className} />;
    case 'BookOpen': return <BookOpen className={className} />;
    case 'Star': return <Star className={className} />;
    case 'Award': return <Award className={className} />;
    case 'FolderHeart': return <FolderHeart className={className} />;
    default: return <Layers className={className} />;
  }
};

/** Icon riêng của chủ đề (mỗi chủ đề hệ thống một icon); chủ đề tự nạp dùng icon lưu trong dữ liệu */
export const TopicGlyph: React.FC<{ topicId: string; iconName: string; className?: string }> = ({ topicId, iconName, className = 'h-6 w-6' }) => {
  const Icon = TOPIC_ICON[topicId];
  return Icon ? <Icon aria-hidden className={className} /> : renderTopicIcon(iconName, className);
};
