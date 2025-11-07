import React from "react";
import { Routes, Route } from "react-router-dom";
import Header from "./components/Header";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import MyProducts from "./pages/MyProducts";
import PrivateRoute from "./components/PrivateRoute";
import Pending from "./pages/Pending";
import UploadProduct from "./pages/UploadProduct"; // ✅ new page
import HistoryLookup from "./pages/HistoryLookup";
export default function App() {
  return (
    <>
      <Header />
      <div className="container mt-3">
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/products" element={<Products />} />
          <Route path="/products/:id" element={<ProductDetail />} />

          {/* Protected routes */}
          <Route
            path="/my"
            element={
              <PrivateRoute>
                <MyProducts />
              </PrivateRoute>
            }
          />

          <Route
            path="/products/upload"
            element={
              <PrivateRoute>
                <UploadProduct />
              </PrivateRoute>
            }
          />

          <Route
            path="/pending"
            element={
              <PrivateRoute>
                <Pending />
              </PrivateRoute>
            }
          />
          <Route path="/history" element={<HistoryLookup />} />
        </Routes>
      </div>
    </>
  );
}
